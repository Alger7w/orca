import fs from 'node:fs'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {createRequire} from 'node:module'
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const PLAN={one:[0],combo:[0],limit:[0]}
const NAMES={A:'alice',B:'bob',C:'carol'}
export async function drive({RUN,PORT,app,electron,WT,step,log}){
const win=process.platform==='win32',mac=process.platform==='darwin',pid=app.pid,flow=process.env.FLOW
const {chromium}=createRequire(path.join(WT,'package.json'))('playwright-core')
const b=await chromium.connectOverCDP('http://127.0.0.1:'+PORT)
const c=await b.newBrowserCDPSession()
const verify=async()=>{if(app.exitCode!==null||!(await c.send('SystemInfo.getProcessInfo')).processInfo.some(x=>x.type==='browser'))throw Error('identity')}
await verify()
let p
for(let i=0;i<60&&!p;i++){p=b.contexts()[0].pages().find(x=>x.url().includes('index.html'));await wait(500)}
if(!p)throw Error('no renderer')
p.setDefaultTimeout(8000)
const click=async loc=>{await loc.first().click({force:true})}
const key=k=>p.keyboard.press(k)
const lines=f=>fs.existsSync(RUN+'/'+f)?fs.readFileSync(RUN+'/'+f,'utf8').trim().split('\n').filter(Boolean).map(x=>JSON.parse(x)):[]
const events=()=>lines('events'),turns=()=>lines('trace')
const until=async(ms,test)=>{const end=Date.now()+ms;for(;;){const v=await test();if(v)return v;if(Date.now()>end)return null;await wait(150)}}
const starts=sid=>events().filter(e=>e.event==='claude/start'&&e.sessionId===sid)
const settingsClose=p.locator('button[aria-label="Close settings"]')
const dialog=p.locator('[data-account-move]')
const sw=who=>p.locator(`button[aria-label^="Switch"][aria-label*="Claude"][aria-label*="${NAMES[who]}" i]`).last()
const dismiss=async()=>{for(let n=0;n<4;n++){const x=p.getByRole('button',{name:/^(Skip|Got it|Dismiss|Not now|Maybe later)$/i}).first();if(!await x.isVisible())break;await click(x);await wait(400)}}
const records=async()=>p.evaluate(async()=>{const s=await window.api.session.get('local',{deferHydrationConfirm:true});return Object.values(s.sleepingAgentSessionsByPaneKey??{}).map(v=>[v.providerSession?.id,v.origin])}).catch(()=>[])
const tabs=()=>p.locator('[data-tab-id]').evaluateAll(es=>[...new Set(es.map(e=>e.dataset.tabId))])
const screen=()=>p.evaluate(()=>[...document.querySelectorAll('.xterm')].filter(e=>e.getClientRects().length).map(e=>e.innerText).join('\n'))
const errors=()=>['app1.log','app2.log'].flatMap(f=>fs.existsSync(RUN+'/'+f)?fs.readFileSync(RUN+'/'+f,'utf8').split('\n').filter(x=>/pane_restart_|could not restart an agent pane|could not retire/.test(x)):[]).slice(-6)

const launch=async kind=>{
 const before=await tabs()
 const [seen,talk]=[events().length,turns().length]
 await click(p.locator('button[aria-label="New tab"]:visible'));await wait(1000)
 const item=p.locator('[data-agent-launch-row]').filter({hasText:/Claude/i}).first()
 if(kind==='chat'){
  await click(p.locator('button[aria-label="Configure Claude"]'));await wait(1000)
  const card=p.locator('[data-agent-launch-card]')
  await click(card.locator('[contenteditable=true]'))
  await p.keyboard.insertText('HistoryMarker')
  await click(card.locator('button[aria-label="Launch chat"]'))
 }else await click(item.getByText('Claude',{exact:true}))
 const start=await until(25000,()=>kind==='chat'?turns().slice(talk).find(x=>x.turn):events().slice(seen).find(e=>e.event==='claude/start'))
 if(!start)throw Error('no '+kind)
 await wait(1500)
 const id=(await tabs()).find(x=>!before.includes(x))
 if(kind==='terminal'){
  await click(p.locator('.xterm:visible').last());await p.keyboard.type('MARKfirst',{delay:40});await key('Enter')
  if(!await until(8000,()=>events().find(e=>e.event==='claude/prompt'&&e.sessionId===start.sessionId)))throw Error('no turn')
 }
 await wait(1200)
 return {kind,id,sid:start.sessionId}
}
const accounts=async()=>{
 if(await settingsClose.isVisible())return
 await click(p.locator('button[aria-label="Usage"]'));await wait(600)
 await click(p.getByText(/Manage Accounts/i).last());await wait(1200);await dismiss()
}
const moveAll=async()=>{
 log('question '+(await dialog.innerText()).split('\n').filter(Boolean)[0])
 await p.getByRole('button',{name:/^Move all|^Move \d|^Move$/}).last().press('Enter')
 await dialog.waitFor({state:'hidden'}).catch(()=>{})
}
const closeSettings=async()=>{if(await settingsClose.isVisible())await click(settingsClose);await wait(900)}
const check=async(tag,all,account,refused)=>{
 let bad=0
 for(const s of all){
  await click(p.locator(`[data-tab-id="${s.id}"]`));await wait(700)
  const text=(tag+s.sid.slice(0,4)).replace(/\W/g,'')
  if(s.kind==='chat'){
   const box=p.locator('[contenteditable=true]:visible').last()
   await click(box);await p.keyboard.insertText(text);await key('Enter')
   const got=await until(25000,()=>turns().find(x=>x.turn?.includes(text)))
   const ok=got?.sessionId===s.sid&&got.account.toUpperCase()===account
   bad+=!ok
   log(`RESULT ${flow} ${tag} chat ${s.sid.slice(0,8)} ${ok?'ok':'FAIL'} arrived=${got?.account??'no'} same=${got?.sessionId===s.sid}`)
   continue
  }
  if(refused===s.sid){
   const shown=await until(8000,async()=>/refuses this session/.test(await screen()))
   log(`RESULT ${flow} ${tag} refused ${s.sid.slice(0,8)} shown=${!!shown} record=${JSON.stringify((await records()).find(r=>r[0]===s.sid)??null)}`)
   continue
  }
  const banner=async()=>[...(await screen()).replace(/\s*\n\s*/g,' ').matchAll(/Account ([ABC]), session=([\w-]+)/g)].at(-1)
  const shown=await until(8000,async()=>{const m=await banner();return m?.[1]===account&&m[2]===s.sid})
  await click(p.locator('.xterm:visible').last());await p.keyboard.type(text,{delay:30});await key('Enter')
  const got=await until(8000,()=>events().find(e=>e.event==='claude/prompt'&&e.text.includes(text)))
  const ok=!!shown&&got?.sessionId===s.sid&&got.account===account
  bad+=!ok
  log(`RESULT ${flow} ${tag} terminal ${s.sid.slice(0,8)} ${ok?'ok':'FAIL'} screen=${(await banner())?.[1]??'none'} arrived=${got?.account??'no'} same=${got?.sessionId===s.sid} record=${JSON.stringify((await records()).find(r=>r[0]===s.sid)??null)}`)
  await wait(500)
 }
 log(`PASSED ${flow} ${tag} account ${account} ${bad?'NO '+bad:'yes'} errors ${JSON.stringify(errors())}`)
}

const saved=RUN+'/state.json'
const mod=mac?'Meta':'Control'
const pages=()=>b.contexts().flatMap(c=>c.pages()).filter(x=>x.url().includes('index.html'))
const last=sid=>starts(sid).at(-1)?.account
const path_=sid=>starts(sid).map(e=>e.account).join('>')
const show=async(pg,id)=>pg.locator(`[data-tab-id="${id}"]`).first().click({force:true})
const banners=async pg=>[...(await pg.evaluate(()=>[...document.querySelectorAll('.xterm')].filter(e=>e.getClientRects().length).map(e=>e.innerText).join('\n'))).replace(/\s*\n\s*/g,' ').matchAll(/Account ([ABC]), session=([\w-]+)/g)].at(-1)
const got=t=>events().filter(e=>e.event==='claude/prompt'&&e.text.includes(t))
const limitNow=async(pg,s)=>{
 await show(pg,s.id);await wait(500)
 await pg.locator('.xterm:visible').first().click({force:true});await pg.keyboard.type('FULL_QA_TERMINAL_LIMIT',{delay:12});await pg.keyboard.press('Enter')
 if(!await until(8000,()=>events().find(e=>e.event==='claude/limit'&&e.sessionId===s.sid)))throw Error('no limit')
}
// Shows the tab, waits for the replacement's screen, types once, counts who received it.
const probe=async(pg,s,name,fast)=>{
 const want=last(s.sid),text='typed'+name+s.sid.slice(0,4)
 await show(pg,s.id);const t0=Date.now()
 if(fast)await pg.keyboard.type(text,{delay:4})
 const typed=Date.now()-t0
 const shown=await until(8000,async()=>{const m=await banners(pg);return m?.[1]===want&&m[2]===s.sid})
 const ms=Date.now()-t0
 if(!fast){await pg.locator('.xterm:visible').first().click({force:true});await pg.keyboard.type(text,{delay:20})}
 await wait(fast?1500:200);await pg.keyboard.press('Enter')
 await until(5000,()=>got(text.slice(-7)).length)
 await wait(700)
 const hits=got(fast?text.slice(-4):text).filter(e=>/typed|^\w+$/.test(e.text))
 const ok=!!shown&&hits.length===1&&hits[0].sessionId===s.sid&&hits[0].account===want&&hits[0].text===text
 log(`RESULT ${name} ${path_(s.sid)} ${ok?'ok':'FAIL'} screen=${(await banners(pg))?.[1]??'none'} in ${shown?ms:'never'} ms arrived=${hits.length} text=${JSON.stringify(hits.map(e=>e.text))} own=${hits.every(e=>e.sessionId===s.sid)}${fast?` typedWithin=${typed} ms toast=${JSON.stringify(await pg.locator('[data-sonner-toast]').allInnerTexts())}`:''}`)
 return ok
}
try{
await p.setViewportSize({width:1440,height:960});await wait(5000);await key('Escape')
await closeSettings();await dismiss()
if(step==='restart'){
 const all=JSON.parse(fs.readFileSync(saved,'utf8'));await wait(3000)
 for(const s of all)await probe(p,s,'Restart')
 return
}
const row=p.locator('[role=option][data-worktree-id]')
await click(row.getByText('main',{exact:true}));await wait(1200)
await wait(1500)
const mk=()=>launch('terminal')
if(flow==='window'){
 const [w,o,keep]=[await mk(),await mk(),await mk()]
 for(const s of [w,o]){
  await p.locator(`[data-tab-id="${s.id}"]`).first().click({button:'right',force:true});await wait(600)
  const item=p.getByRole('menuitem',{name:/Move to New Window/})
  if(s===w)await item.click({force:true})
  else{await p.getByRole('menuitem',{name:/^Move to Window/}).press('ArrowRight');await wait(500);await p.getByRole('menuitem').last().press('Enter')}
  await wait(4000)
 }
 const q=pages().find(x=>x!==p);if(!q)throw Error('no second window')
 log('second window tabs '+await q.locator('[data-tab-id]').count())
 await limitNow(q,w);await show(q,o.id)
 if(!await until(90000,()=>last(w.sid)!=='A'))throw Error('not moved')
 await wait(6000);await probe(q,w,'OtherWindow');await probe(q,o,'OtherWindowNeighbour');await probe(p,keep,'FirstWindow')
 return
}
const plain=await mk(),fast=await mk(),twice=await mk(),split=await mk(),ends=await mk(),other=await mk()
await show(p,split.id);await wait(500);await p.locator('.xterm:visible').first().click({force:true})
await key(mac?'Meta+d':'Control+Shift+d');await wait(2500)
const panes=await p.locator('.xterm:visible').count();log('split panes '+panes)
fs.writeFileSync(RUN+'/twice',twice.sid);if(!win)fs.writeFileSync(RUN+'/ends',ends.sid)
const hurt=[plain,fast,twice,split,...(win?[]:[ends])]
for(const s of hurt)await limitNow(p,s)
await show(p,other.id)
const zero=Date.now()
const moved=await until(100000,()=>hurt.every(s=>last(s.sid)!=='A')&&last(twice.sid)==='C')
log(`hidden moves done=${!!moved} after ${Date.now()-zero} ms: `+hurt.map(s=>path_(s.sid)).join(' '))
await wait(6000)
await probe(p,fast,'Fast',true);await probe(p,plain,'Plain');await probe(p,twice,'Twice');await probe(p,split,'Split')
if(panes>1){await p.locator('.xterm:visible').nth(1).click({force:true});await p.keyboard.type('echo side$((40+2))',{delay:20});await key('Enter');await wait(1200);log('RESULT SplitShell '+(/side42/.test(await screen())||win?'ok':'FAIL'))}
if(!win){const there=await p.locator(`[data-tab-id="${ends.id}"]`).count();log(`ended replacement: ended=${!!events().find(e=>e.event==='claude/ends')} starts=${path_(ends.sid)} tab still there=${there}`)
 if(there){await show(p,ends.id);await wait(4000);log('ended shows '+JSON.stringify((await screen()).slice(-260))+' starts='+path_(ends.sid)+' text '+JSON.stringify((await p.locator('body').innerText()).split('\n').filter(t=>/ended|Restart|Close/.test(t)).slice(0,6)))}}
await probe(p,other,'NeverLimited')
fs.writeFileSync(saved,JSON.stringify([plain,twice]))
}catch(e){
log('trace '+JSON.stringify(events().filter(e=>e.event!=='version'&&e.event!=='claude/hook').map(e=>[e.event,e.account,e.sessionId?.slice(0,5),e.text?.slice(0,20)]).slice(-40)))
log('controls '+await p.evaluate(()=>[...document.querySelectorAll('button,[role=menuitem]')].filter(e=>e.getClientRects().length).slice(-30).map(x=>(x.ariaLabel||x.innerText).slice(0,60)).join('|')))
throw e
}finally{await b.close()}
}
