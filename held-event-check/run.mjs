// run.mjs <old|new> <provider-login-case> <slot>: one fresh home, scheduled jobs that meet a usage limit. Loopback only, invented accounts.
import fs from 'node:fs';import path from 'node:path';import net from 'node:net';import {randomUUID,createHash} from 'node:crypto'
import {spawn,spawnSync,execFileSync} from 'node:child_process';import {setTimeout as sleep} from 'node:timers/promises';import {DatabaseSync} from 'node:sqlite'
const [build,kase,slot]=process.argv.slice(2),q=import.meta.dirname,h=path.join(q,'r',build+'-'+kase),bin=h+'/bin',mac=process.platform==='darwin'
const CO={old:process.env.CHECKOUT_OLD,new:process.env.CHECKOUT_NEW},[P,login,W]=kase.split('-'),up=W==='upgrade',mport=9500+ +slot,J=JSON.stringify
let co=CO[up?'old':build]
const T00=Date.now(),AG=fs.readFileSync(q+'/agents','utf8').trim().split(/\s+/),CRED=['security','gdbus','secret-tool','kwallet-query','keyctl']
for(const d of ['bin','real','stand','data','tmp','run','work','.claude','.codex','config','cache','share','state'])fs.mkdirSync(h+'/'+d,{recursive:true,mode:0o700})
fs.copyFileSync(q+'/guard.cjs',h+'/guard.cjs');fs.copyFileSync(q+'/agents',h+'/agents');fs.writeFileSync(h+'/events','');fs.writeFileSync(h+'/requests','');fs.writeFileSync(h+'/as-packaged','1')
{const d=JSON.parse(fs.readFileSync(`${q}/profile-${up?'old':build}.json`,'utf8'));Object.assign(d.settings,{automaticAccountSwitching:false,nativeChatAutoContinueAfterUsageLimit:true,nativeChatAutoContinueAfterUsageLimitDefaultedOn:true,nativeChatQueueFollowUps:true,botFollowUps:'queue',botsEnabled:true,agentDefaultSurface:'chat',nativeChatProviders:{claude:true,codex:true,antigravity:true},claudeOAuthUsageEnabled:true})
 d.ui={...d.ui,contextualToursAutoEligible:false};fs.writeFileSync(h+'/data/orca-data.json',J(d))}
fs.symlinkSync(process.execPath,bin+'/node')
for(const a of [...AG,...CRED,'dbus-send','busctl','pass','xdg-open','open','browser'])if(a!=='claude'&&a!=='codex')
 fs.writeFileSync(bin+'/'+a,`#!/bin/sh\necho '{"standIn":"${a}"}' >> "${h}/events"\nexit ${a==='security'?44:/open|browser/.test(a)?0:1}\n`,{mode:0o755})
// The app asks for a notification service through this program; that one question may go to the private bus, nothing else.
if(!mac)fs.writeFileSync(bin+'/dbus-send',`#!/bin/sh\ncase "$*" in *org.freedesktop.Notifications.GetCapabilities*) exec /usr/bin/dbus-send "$@";; esac\necho '{"standIn":"dbus-send"}' >> "${h}/events"\nexit 1\n`,{mode:0o755})
// The real programs. Only signing in is a stand-in, because a login needs the provider's own page.
for(const a of ['claude','codex']){fs.symlinkSync(fs.realpathSync(`${process.env.RUNNER_TEMP}/real/node_modules/.bin/${a}`),h+'/real/'+a);fs.writeFileSync(h+'/stand/'+a,`#!${bin}/node\n`+fs.readFileSync(q+'/stand.cjs','utf8'),{mode:0o755})
 fs.writeFileSync(bin+'/'+a,`#!/bin/sh\nl=;for x in "$@"; do [ "$x" = login ] && l=1; [ "$x" = status ] && l=; done\n[ $l ] && exec "${h}/stand/${a}" "$@"\n${a==='claude'?`export ANTHROPIC_BASE_URL=http://127.0.0.1:${mport} CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1 DISABLE_AUTOUPDATER=1\n`:''}exec "${h}/real/${a}" "$@"\n`,{mode:0o755})}
if(P==='antigravity'){fs.writeFileSync(h+'/mport',String(mport));fs.copyFileSync(q+'/agy.cjs',h+'/stand/agy.cjs');fs.writeFileSync(bin+'/agy',`#!/bin/sh\nexport QA_AGY_ROOT="${h}"\nexec "${bin}/node" "${h}/stand/agy.cjs" "$@"\n`,{mode:0o755})
 const g=h+'/.gemini/antigravity-cli',e=o=>Buffer.from(J(o)).toString('base64url');fs.mkdirSync(g,{recursive:true,mode:0o700});fs.writeFileSync(g+'/installation_id','00000000-0000-4000-8000-000000000001\n',{mode:0o600})
 fs.writeFileSync(g+'/antigravity-oauth-token',J({auth_method:'consumer',unified:false,token:{access_token:'at-invented',refresh_token:'rt-invented',expiry:'2030-01-01T00:00:00Z',token_type:'Bearer'},id_token:e({alg:'RS256',typ:'JWT'})+'.'+e({iss:'https://accounts.google.com',sub:'invented',aud:'invented',exp:4102444800})+'.x'}),{mode:0o600})}
for(const f of ['.zshenv','.zprofile','.zshrc','.bash_profile','.bashrc','.profile'])fs.writeFileSync(h+'/'+f,`export PATH="${bin}:$PATH"\n`)
const toml=`model = "gpt-5.4"\nmodel_provider = "mock"\nchatgpt_base_url = "http://127.0.0.1:${mport}/backend-api"\napproval_policy = "never"\nsandbox_mode = "danger-full-access"\n[model_providers.mock]\nname = "Mock"\nbase_url = "http://127.0.0.1:${mport}/v1"\nenv_key = "MOCK_OPENAI_KEY"\nwire_api = "responses"\nsupports_websockets = false\nenv_http_headers = { "x-qa-home" = "CODEX_HOME" }\n`
const toml2=toml.replace('env_key = "MOCK_OPENAI_KEY"','requires_openai_auth = true')
fs.writeFileSync(h+'/.codex/config.toml',P==='codex'&&login==='saved'?'':toml)
if(login==='system'){const enc=o=>Buffer.from(J(o)).toString('base64url'),jwt=enc({alg:'none',typ:'JWT'})+'.'+enc({email:'Example System',exp:4102444800,'https://api.openai.com/auth':{chatgpt_account_id:'acct-system',chatgpt_plan_type:'plus',chatgpt_user_id:'u-system'}})+'.x'
 if(P==='codex')fs.writeFileSync(h+'/.codex/auth.json',J({auth_mode:'chatgpt',tokens:{id_token:jwt,access_token:jwt,refresh_token:'invented-system',account_id:'acct-system'},last_refresh:new Date().toISOString()}),{mode:0o600})
 else fs.writeFileSync(h+'/.claude/.credentials.json',J({claudeAiOauth:{accessToken:'invented-system',refreshToken:'invented-system',expiresAt:Date.now()+2592e6,scopes:['user:inference','user:profile','user:sessions:claude_code'],subscriptionType:'max',rateLimitTier:'default_claude_max_20x'}}),{mode:0o600})}
fs.writeFileSync(h+'/.claude/.claude.json',J({hasCompletedOnboarding:true,...(login==='system'&&P==='claude'?{oauthAccount:{emailAddress:'Example System',accountUuid:'qa-system',organizationUuid:'org-system',organizationName:'Example'}}:{})}))
execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','2','-keyout',h+'/tls.key','-out',h+'/tls.crt','-subj','/CN=mock','-addext','subjectAltName=DNS:api.anthropic.com,DNS:chatgpt.com'],{stdio:'ignore'})
execFileSync('/bin/sh',['-c','git init -q -b main . && git -c user.name=Example -c user.email=example@example.invalid commit -q --allow-empty -m start'],{cwd:h+'/work',env:{PATH:'/usr/bin:/bin',HOME:h}})
const proxy=`http://127.0.0.1:${mport}`
const env={HOME:h,USERPROFILE:h,USER:process.env.USER,LOGNAME:process.env.USER,SHELL:mac?'/bin/zsh':'/bin/bash',LANG:'en_US.UTF-8',TMPDIR:h+'/tmp',ZDOTDIR:h,PATH:bin+':/usr/bin:/bin:/usr/sbin:/sbin',FIXTURE_ROOT:h,CLAUDE_CONFIG_DIR:h+'/.claude',CODEX_HOME:h+'/.codex',DO_NOT_TRACK:'1',MOCK_OPENAI_KEY:'invented',
 HTTP_PROXY:proxy,HTTPS_PROXY:proxy,NO_PROXY:'127.0.0.1,localhost',NODE_TLS_REJECT_UNAUTHORIZED:'0',NODE_EXTRA_CA_CERTS:h+'/tls.crt',CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC:'1',DISABLE_AUTOUPDATER:'1',
 ORCA_BACKGROUND_LAUNCH:'1',ORCA_E2E_HEADLESS:'1',ORCA_E2E_USER_DATA_DIR:h+'/data',ORCA_E2E_HOME_DIR:h,ORCA_DISABLE_MACOS_LOGIN_SHELL:'1',ORCA_TELEMETRY_DISABLED:'1',AGY_CLI_FORCE_FILE_TOKEN_STORAGE:'1',NODE_ENV:'development',
 ...(mac?{}:{DISPLAY:':'+(100+ +slot),BROWSER:bin+'/browser',XDG_RUNTIME_DIR:h+'/run',XDG_CONFIG_HOME:h+'/config',XDG_CACHE_HOME:h+'/cache',XDG_DATA_HOME:h+'/share',XDG_STATE_HOME:h+'/state',XDG_DATA_DIRS:h+'/none',DBUS_SESSION_BUS_ADDRESS:`unix:path=${h}/run/bus`,DBUS_SYSTEM_BUS_ADDRESS:`unix:path=${h}/nobus`})}
const clean=s=>s.replaceAll(h,'<run>').replaceAll(process.env.RUNNER_TEMP,'<temp>').replace(/\/(Users|home)\/[^/\s"]+/g,'<home>')
const log=x=>console.log(clean(J({at:Date.now()-T00,...x}))),lines=f=>fs.readFileSync(h+'/'+f,'utf8').split('\n').flatMap(l=>{try{return [JSON.parse(l)]}catch{return []}}),of=k=>lines('events').filter(e=>e[k])
async function until(f,ms=20000,every=60,what=''){const t=Date.now();for(;;){const v=await f();if(v)return v;if(Date.now()-t>ms)throw Error('deadline '+(what||String(f).slice(0,110)));await sleep(every)}}
const kids=[],foreign=new Map()
const table=()=>execFileSync('/bin/ps',['-axww','-o','pid=,command='],{encoding:'utf8',maxBuffer:5e7,env:{LC_ALL:'C',COLUMNS:'4000'}}).split('\n').flatMap(l=>{const m=/^\s*(\d+)\s+(.*)$/.exec(l);return m?[{pid:+m[1],cmd:m[2]}]:[]})
const watch=setInterval(()=>{try{for(const r of table()){const f=r.cmd.split(' ')[0];if(f[0]==='/'&&(CRED.includes(path.basename(f))||AG.includes(path.basename(f)))&&!f.startsWith(q+'/r/')&&!f.includes('/real/'))foreign.set(f,r.cmd.slice(0,120))}}catch{}},700)
const mine=()=>table().filter(r=>r.cmd.includes(h+'/')&&r.pid!==process.pid)
// What the outside says. Written whole, so a request never sees half a file.
const n=()=>Math.floor(Date.now()/1000);let world={far:n()+3*86400}
const tell=w=>{if(w)world[P]=w.from?w:undefined;fs.writeFileSync(h+'/ctl.tmp',J(world));fs.renameSync(h+'/ctl.tmp',h+'/ctl.json')}
tell()
const asks=()=>lines('requests').filter(r=>r.model===P&&!r.aux),usageAsks=()=>lines('requests').filter(r=>r.usage===P)
const inspPort=()=>{try{return JSON.parse(fs.readFileSync(h+'/insp','utf8')).port}catch{}},cdpPort=()=>{try{return +fs.readFileSync(h+'/data/DevToolsActivePort','utf8').split('\n')[0]}catch{}}
async function attach(port,ok=()=>true,ms=60000){
 const t=await until(async()=>{try{return (await (await fetch(`http://127.0.0.1:${port()}/json/list`,{signal:AbortSignal.timeout(3000)})).json()).find(ok)}catch{}},ms,150,'attach '+port.name)
 const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j})
 let i=0;const w=new Map();ws.onmessage=({data})=>{const m=JSON.parse(data);w.get(m.id)?.(m.result??m.error);w.delete(m.id)}
 const call=(method,params={})=>new Promise((r,j)=>{w.set(++i,r);ws.send(J({id:i,method,params}));setTimeout(()=>j(Error('no answer '+method)),30000).unref()})
 const run=async expression=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(String(r.exceptionDetails.exception?.description).slice(0,400));return r.result?.value}
 const frame=()=>new Promise(r=>ws.addEventListener('message',m=>{const x=JSON.parse(m.data);if(x.method==='Page.screencastFrame')r(x.params.data)}))
 return {call,run,frame,close:()=>new Promise(r=>{ws.onclose=r;ws.close();setTimeout(r,500)})}}
let app,page,run,launches=0,proofs=0
let started=0
async function launch(){for(const f of ['insp','data/DevToolsActivePort'])fs.rmSync(h+'/'+f,{force:true});launches++
 const exe=mac?fs.realpathSync(co+'/node_modules/electron/dist')+'/Electron.app/Contents/MacOS/Electron':co+'/node_modules/electron/dist/electron'
 const a=['--remote-debugging-port=0','-r',h+'/guard.cjs',...(mac?['--use-mock-keychain','--password-store=basic']:['--password-store=gnome-libsecret']),'--disable-background-networking','--ignore-certificate-errors','--proxy-server='+proxy,'--proxy-bypass-list=localhost,127.0.0.1',...(mac?[co,'-ApplePersistenceIgnoreState','YES']:['--ozone-platform=x11','--no-sandbox','--disable-gpu',co])]
 const out=fs.openSync(h+'/app.log','a');started=Date.now();const c=spawn(exe,a,{env,cwd:co,detached:true,stdio:['ignore',out,out]}),me={pid:c.pid};c.on('exit',(code,sig)=>{me.gone=Date.now();me.exit=code??sig});app=me
 const t0=Date.now(),early=until(()=>me.gone,95000,200).then(()=>{throw Error('app exited early '+me.exit)});early.catch(()=>{})
 await Promise.race([early,(async()=>{const main=await attach(inspPort);const e=`process.getBuiltinModule('module').createRequire(${J(co+'/x.js')})('electron')`
 page=await attach(cdpPort,x=>x.type==='page'&&/index\.html/.test(x.url));run=page.run
 await until(()=>run('!!window.__store&&!!window.api?.codexAccounts&&!!window.api?.runtime?.call&&!!document.querySelector("button")').catch(()=>false),45000)
 let proof;await until(async()=>{proof=await main.run(`(()=>{const {app,BrowserWindow}=${e},f=process.getBuiltinModule('fs'),first=c=>process.env.PATH.split(':').map(d=>d+'/'+c).find(x=>f.existsSync(x))
return {guard:globalThis.__qaGuard===true,data:app.getPath('userData')===${J(h+'/data')},home:app.getPath('home')===${J(h)},hidden:BrowserWindow.getAllWindows().every(w=>!w.isVisible()),stand_ins:f.readFileSync(${J(h+'/agents')},'utf8').trim().split(/\\s+/).every(c=>first(c)===${J(bin+'/')}+c),background:process.env.ORCA_BACKGROUND_LAUNCH==='1',group:process.getgid()===${process.getgid()}}})()`);return Object.values(proof).every(v=>v)},20000,250).catch(()=>{})
 if(!Object.values(proof).every(v=>v)){log({proof});throw Error('isolation not proven')}
 await main.close();proofs++;await page.call('Emulation.setDeviceMetricsOverride',{width:1280,height:840,deviceScaleFactor:1,mobile:false});await page.call('Emulation.setFocusEmulationEnabled',{enabled:true})
 log({ready:launches,proofOk:true,version:co===CO.new?'PR':'v1.4.329',ms:Date.now()-t0})})()]);await sleep(2500)}
async function quit(){const me=app;app=null;const t=Date.now();run('window.api.app.quit()').catch(()=>{});const ok=await until(()=>me.gone,20000,50).catch(()=>0);if(!ok){try{process.kill(me.pid,'SIGKILL')}catch{};await sleep(500)}log({quit:true,ms:Date.now()-t,exit:me.exit,forced:!ok});await sleep(800)}
const rpc=async(method,params={},orch)=>{const r=await run(`window.api.runtime.call(${J({method,params,...(orch?{orchestration:{contractVersion:1,requestId:randomUUID()}}:{})})})`);if(!r||r.ok===false)throw Error(method+' '+J(r?.error??r).slice(0,300));return r.result??r}
// A person's hands: real pointer and key events inside the page, never the desktop's.
const at=async js=>run(`(()=>{const e=${js};if(!e)return null;e.scrollIntoView?.({block:'nearest'});const r=e.getBoundingClientRect();return r.width?[r.x+r.width/2,r.y+r.height/2]:null})()`)
async function click(js,what,ms=12000){const [x,y]=await until(()=>at(js),ms,150,'to click: '+what);for(const type of ['mouseMoved','mousePressed','mouseReleased'])await page.call('Input.dispatchMouseEvent',{type,x,y,button:type==='mouseMoved'?'none':'left',clickCount:type==='mouseMoved'?0:1});await sleep(350)}
const shown=`(e=>e.checkVisibility()&&e.getBoundingClientRect().width>0)`
const byText=t=>`(()=>{const w=document.createTreeWalker(document.body,4);for(let x;x=w.nextNode();){const e=x.parentElement;if(x.data.trim()===${J(t)}&&e&&(${shown})(e))return e}})()`
const box=`[...document.querySelectorAll('[data-native-chat-composer-scope] [contenteditable=true]')].find(${shown})`
const key=async(k,code)=>{for(const type of ['keyDown','keyUp'])await page.call('Input.dispatchKeyEvent',{type,key:k,code:k,windowsVirtualKeyCode:code,...(k==='Enter'&&type==='keyDown'?{text:'\r'}:{})})}
async function say(text){await click(box,'message box',15000);await page.call('Input.insertText',{text});await sleep(250);await key('Enter',13);await sleep(700);const left=await run(`${box}?.innerText.trim()??''`);if(left.includes(text)){await key('Enter',13);await sleep(500)}}
const open=async name=>{for(let i=0;;i++){try{await click(byText(name),name);await until(()=>at(box),7000,150,'chat of '+name);return}catch(e){log({openAgain:e.message,page:(await run('document.body.innerText')).replace(/\s+/g,' ').slice(0,500)});if(i===2)throw e;if(i===1&&sid)await rpc('agentSession.reveal',{sessionId:sid}).catch(x=>log({reveal:x.message}))}}}
async function shot(name){try{for(const t of ['Later','No thanks']){const xy=await at(byText(t)).catch(()=>null);if(xy)await click(byText(t),t,2000).catch(()=>{})}await sleep(400);const r=await Promise.race([page.call('Page.captureScreenshot',{format:'png',fromSurface:true}),sleep(6000)])??await (async()=>{const got=page.frame();await page.call('Page.startScreencast',{format:'png',maxWidth:1280,maxHeight:840});await run('document.body.style.outline="0px solid";true');const data=await Promise.race([got,sleep(6000)]);await page.call('Page.stopScreencast');return data&&{data}})();if(r?.data)fs.writeFileSync(`${process.env.OUT_DIR}/${build}-${kase}-${name}.png`,Buffer.from(r.data,'base64'));log({shot:name,ok:!!r?.data})}catch(e){log({shot:name,error:e.message})}}
let sid
// ---- what the app has saved
const dbs=()=>fs.readdirSync(h+'/data',{recursive:true}).filter(f=>/\.(db|sqlite3?)$/.test(f)).map(f=>h+'/data/'+f)
let jfile;const journal=(f,write)=>{for(const p of jfile?[jfile]:dbs()){let d;try{d=new DatabaseSync(p,write?{}:{readOnly:true});if(!d.prepare("SELECT 1 FROM sqlite_master WHERE name='journal_items'").get())continue;jfile=p;d.exec('PRAGMA busy_timeout=3000');return f(d)}catch(e){if(jfile)throw e}finally{try{d?.close()}catch{}}}return null}
const rowsOf=s=>s?journal(d=>d.prepare('SELECT item_id id,kind,message_role role,lifecycle_state st,payload_json p FROM journal_items WHERE session_id=? AND hidden=0 ORDER BY sequence,sequence_index,ordinal').all(s))??[]:[]
const limitOf=p=>p.failure?.usageLimit??p.body?.failure?.usageLimit
// One word per saved row: what was sent, what was answered, how each turn ended.
const talk=s=>rowsOf(s).flatMap(r=>{const p=JSON.parse(r.p),m=[...new Set(r.p.match(/\bQA(?:JOB|ANSWER)[A-Z]\d?\b|\bQAEVT\d\b|\bQATYPED\b/g)??[])].join('+');if(r.kind==='turn')return ['turn:'+(p.outcome??p.body?.outcome??p.state??p.body?.state??r.st)];if(r.kind==='message'||r.role)return [`${r.role??'note'}:${/Continue where you left/.test(r.p)?'continue':m||'other'}`];if(r.kind==='status')return [/usageLimitReached/.test(r.p)?'limit:'+new Date(limitOf(p)?.resetsAt??0).toISOString().slice(11,19):'status'+(m?':'+m:'')];return m?[r.kind+':'+m]:[]})
const cutOf=s=>{const l=rowsOf(s),t=l.filter(r=>r.kind==='turn').at(-1),k=l.filter(r=>r.kind==='status'&&/usageLimitReached/.test(r.p)).at(-1);return t&&k&&{sessionId:s,turnItemId:t.id,resetsAt:limitOf(JSON.parse(k.p))?.resetsAt}}
const recordOf=s=>journal(d=>JSON.parse(d.prepare('SELECT record_json r FROM agent_session_records WHERE session_id=?').get(s)?.r??'{}'))??{}
const profileDb=()=>dbs().find(f=>/profile-state\.db$/.test(f)),sha=x=>createHash('sha256').update(x).digest('hex')
function withDb(write,f){const p=profileDb();if(!p)return null;const d=new DatabaseSync(p,write?{}:{readOnly:true});try{d.exec('PRAGMA busy_timeout=3000');return f(d)}finally{d.close()}}
const runs=()=>{try{return withDb(false,d=>d.prepare('SELECT payload FROM profile_state_automation_runs ORDER BY ordinal').all().map(r=>JSON.parse(r.payload)))??[]}catch{return []}}
// "A day later": the saved times of the tested runs and chats go back by `by` ms. The run's createdAt and scheduledFor stay: they name its message.
function dayBack(sids,runIds,by){
 withDb(true,d=>{const rows=d.prepare('SELECT run_id,payload FROM profile_state_automation_runs ORDER BY ordinal').all(),meta=d.prepare('SELECT presence,content_hash FROM profile_state_automation_runs_meta').get(),agg=l=>sha('['+l.map(x=>x.payload).join(',')+']');if(meta.presence!=='array'||agg(rows)!==meta.content_hash)throw Error('saved runs not in the expected form')
  d.exec('BEGIN IMMEDIATE');for(const r of rows)if(runIds.includes(r.run_id)){const o=JSON.parse(r.payload);for(const f of ['startedAt','dispatchedAt','launchedAt'])if(typeof o[f]==='number')o[f]-=by;r.payload=J(o);d.prepare('UPDATE profile_state_automation_runs SET payload=?,content_hash=? WHERE run_id=?').run(r.payload,sha(r.payload),r.run_id)}
  d.prepare('UPDATE profile_state_automation_runs_meta SET content_hash=?').run(agg(rows));d.exec('COMMIT')})
 let moved=0;const back=t=>t?.replace(/(:\s*)(1[78]\d{11})(?=\s*[,}\]])/g,(_,a,b)=>(moved++,a+(+b-by)))
 journal(d=>{d.exec('BEGIN IMMEDIATE');for(const s of sids){for(const r of d.prepare('SELECT rowid i,payload_json p,wire_json w,turn_completed_at t FROM journal_items WHERE session_id=?').all(s))d.prepare('UPDATE journal_items SET payload_json=?,wire_json=?,turn_completed_at=? WHERE rowid=?').run(back(r.p),back(r.w)??null,r.t==null?null:r.t-by,r.i)}d.exec('COMMIT')},true)
 log({savedTimesMovedBackHours:+(by/3600e3).toFixed(2),runFields:'startedAt, dispatchedAt, launchedAt',chatNumbersMoved:moved,cutsNow:sids.map(s=>new Date(cutOf(s)?.resetsAt??0).toISOString())})}
const FINAL=/^(completed|dispatch_failed|skipped)/,brief=r=>r&&({status:r.status,errorCode:r.errorCode??undefined,error:r.error??undefined,answer:r.outputSnapshot?.content?.trim().slice(0,120),more:r.occurrenceCount>1?r.occurrenceCount:undefined})
const phone=async()=>{const [a,b]=await Promise.all([{lastSeenSeq:0},{lastSeenSeq:0,includeDesktopSuppressed:true}].map(p=>rpc('notifications.getMissedSince',p).then(r=>r.notifications,e=>{phone.why=e.message.slice(0,160);return null})));return b??a??[]}
const stateOf=async s=>(await rpc('agent.show',{id:s}).catch(()=>null))?.places?.[0]?.state
// ---- the jobs
const NAMES={A:['Fern','Water the ferns','home'],B:['Moss','Check the moss','own'],C:[null,'Sweep the path','plain'],D:['Ivy','Trim the ivy','own'],E:['Fern','Feed the ferns','home'],F:['Moss','Count the moss','own'],G:[null,'Rake the leaves','plain'],V:['Fern','Answer the garden post','home']}
const bots={},jobs=[],sentEvents=[],homes2=[];let wt
async function bot(name){if(bots[name])return bots[name];const c=asks().length,b=(await rpc('bots.create',{name,agent:P})).bot,home=(await rpc('bots.chat.open',{botId:b.id})).sessionId;await until(()=>asks().length>c,60000,200,'first turn of '+name);await until(async()=>!/working|running|starting/.test(await stateOf(home)??'working'),40000,300,name+' at rest');return bots[name]={id:b.id,home}}
const tree=async()=>wt??=await(async()=>{await run(`window.api.repos.add({path:${J(h+'/work')},kind:'git'}).then(()=>true)`);return until(async()=>(await rpc('worktree.list',{})).worktrees?.find(w=>fs.realpathSync(w.path)===fs.realpathSync(h+'/work')),20000,300,'workspace')})()
async function job(L,rrule,on){const [who,name,kind]=NAMES[L],b=who&&await bot(who),w=b?null:await tree(),event=on?{on,rrule:'FREQ=DAILY;BYHOUR=0;BYMINUTE=0',dtstart:Date.UTC(9999,0,1)}:{rrule,dtstart:Date.now()-120000}
 const a=(await rpc('automation.create',{name,prompt:`QAJOB${L} ${name.toLowerCase()} and tell me how it went`,agentId:P,timezone:'UTC',enabled:true,...event,...(b?{bot:{botId:b.id,runsIn:kind==='home'?'chat':'new',resultsTo:'chat'}}:{launchSetupPatch:{surface:'chat'},repo:w.repoId,workspace:'id:'+w.id,workspaceMode:'existing'})})).automation
 const j={L,name,who:who??'(no bot)',kind,id:a.id,bot:b,on:a.on};jobs.push(j);return j}
// The next full minute that leaves time to set up; every job of a case starts in it.
const soon=(lead=45)=>Math.ceil((Date.now()/1000+lead)/60)*60,cron=(fire,...plus)=>[0,...plus].map(x=>(new Date(fire*1000).getUTCMinutes()+x)%60).sort((a,b)=>a-b).join(',')+' * * * *'
// ---- watching: every run state, every alert, by seconds from the scheduled minute
let T0=0;const keyOf=new Map();const S=t=>+((t-T0)/1000).toFixed(1),states=new Map(),alerts=[];let nSeen=0,phoneSeen=new Set(),phoneOff=new Set()
async function look(){for(const r of runs()){const L=jobs.find(j=>j.id===r.automationId)?.L;if(!L)continue;const k=keyOf.get(r.id)??keyOf.set(r.id,L+(r.event?r.event.key.split(':')[1]:'@'+new Date(r.scheduledFor).toISOString().slice(11,16))+'#'+r.id.slice(0,4)).get(r.id),s=J(brief(r)),l=states.get(k)??[];if(l.at(-1)?.st!==s){l.push({s:S(Date.now()),st:s});states.set(k,l)}}
 const l=of('notice');for(;nSeen<l.length;nSeen++)alerts.push({s:S(l[nSeen].at),to:'desktop',title:l[nSeen].title,body:l[nSeen].body?.slice(0,120)})
 if(app)for(const e of await phone()){const k=(e.notificationEpoch??'')+e.notificationSeq;if(e.type==='dismiss'||phoneSeen.has(k))continue;phoneSeen.add(k);alerts.push({s:S(e.emittedAt??Date.now()),to:'phone',title:e.title,body:e.body?.slice(0,120)})}}
async function watchTo(done,max,rest=0){const t=Date.now();let since;for(;;){await look().catch(e=>log({look:e.message.slice(0,120)}));if(await done())since??=Date.now();if(since&&Date.now()-since>=rest*1000)return true;if(Date.now()-t>max*1000){log({watchedToTheEnd:max+' s without '+String(done).slice(0,80)});return false}await sleep(600)}}
const when=t=>()=>Date.now()/1000>=t,rowsFor=j=>runs().filter(r=>r.automationId===j.id),final=(...l)=>()=>l.every(j=>rowsFor(j).length&&rowsFor(j).every(r=>FINAL.test(r.status)))
const sidOf=j=>rowsFor(j).find(r=>r.chatSessionId)?.chatSessionId
const refused=(...l)=>()=>l.every(j=>lines('requests').some(r=>r.job===j.L&&r.status!==200)&&cutOf(sidOf(j)))
// What stands in the middle of the wait.
const mid=what=>{const o={};for(const [k,l] of states)o[k]=JSON.parse(l.at(-1).st).status;log({MID:what,s:S(Date.now()),runs:o,alertsSoFar:alerts.filter(a=>a.s>-2).map(a=>`${a.s} ${a.to}: ${a.title}`)})}
async function begin(letters,world,opt={}){await launch();const s=await run(`window.api.settings.set({agentDefaultSurface:'chat',nativeChatProviders:{claude:true,codex:true,antigravity:true},automaticAccountSwitching:false,nativeChatAutoContinueAfterUsageLimit:${opt.auto!==false}}).then(()=>window.api.settings.get()).then(s=>({switching:s.automaticAccountSwitching,autoContinue:s.nativeChatAutoContinueAfterUsageLimit,alerts:s.notifications.enabled}))`)
 log({settings:s,hook:of('noticeHook').map(e=>e.noticeHook)});if(opt.first)await opt.first();for(const L of letters)if(NAMES[L][0])await bot(NAMES[L][0]);else await tree()
 await page.call('Emulation.setFocusEmulationEnabled',{enabled:false});await sleep(3000);const fire=soon();T0=fire*1000;nSeen=of('notice').length;for(const e of await phone())phoneSeen.add((e.notificationEpoch??'')+e.notificationSeq)
 for(const L of letters)await job(L,cron(fire,...(opt.plus??[14])));tell(world?world(fire):null);log({jobs:jobs.map(j=>[j.L,j.who,j.name,j.kind]),firstAt:new Date(fire*1000).toISOString(),world:world?.(fire),phoneReadable:phone.why??true,windowFocused:await run('document.hasFocus()')});return fire}
function sum(){const rq=lines('requests'),homes=[...new Set(jobs.map(j=>j.bot?.home).filter(Boolean))]
 for(const [k,l] of states)log({RUN:k,states:l.map(x=>({s:x.s,...JSON.parse(x.st)}))})
 log({ORDER:rq.filter(r=>r.job&&r.at>=T0-3000).map(r=>`${S(r.at)} ${r.job}${r.ev??''}${r.cont?' continue':''} ${r.status}`)});const every=[...new Set(jobs.flatMap(j=>[j.bot?.home,...rowsFor(j).map(r=>r.chatSessionId)]).concat(homes2).filter(Boolean))].flatMap(talk)
 for(const no of sentEvents){const rs=runs().filter(r=>r.event&&(r.event.key==='garden:'+no||r.eventKeys?.includes('garden:'+no)));log({EVT:no,runs:rs.map(r=>({...brief(r),alone:!(r.eventKeys?.length)})),prompts:every.filter(x=>x.startsWith('user:')&&x.includes('QAJOBV')&&x.includes('QAEVT'+no)).length,answers:every.filter(x=>x.startsWith('assistant')&&x.includes('QAANSWERV'+no)).length})}
 log({OPEN:runs().filter(r=>!FINAL.test(r.status)).map(r=>keyOf.get(r.id)??r.id.slice(0,4))})
 for(const j of jobs){const ids=[...new Set(rowsFor(j).map(r=>r.chatSessionId).filter(Boolean))],own=ids.flatMap(talk),home=j.bot?talk(j.bot.home):[],mine=rq.filter(r=>r.job===j.L),ans=l=>l.filter(x=>x.includes('QAANSWER'+j.L)).length,mineAlerts=alerts.filter(a=>j.bot?a.title?.startsWith(j.who):a.title?.includes(j.name)||!Object.values(NAMES).some(n=>n[0]&&a.title?.startsWith(n[0])))
  log({JOB:j.L,kind:j.kind,runs:rowsFor(j).map(brief),chats:ids.map(talk),homeChat:j.kind==='own'?home:undefined,modelRequests:mine.length,refusedByLimit:mine.filter(r=>r.status===429).length,jobSentToModel:mine.filter(r=>r.fresh).length,continues:mine.filter(r=>r.cont).length,jobInChat:own.filter(x=>x.startsWith('user:QAJOB'+j.L)).length,answersInOwnChat:ans(own.filter(x=>x.startsWith('assistant'))),answersInHomeChat:j.kind==='own'?ans(home):undefined,accounts:[...new Set(mine.map(r=>r.acc))],launchedOn:ids.map(s=>recordOf(s).launchedAccount?.route),desktop:mineAlerts.filter(a=>a.to==='desktop').map(a=>`${a.s} ${a.title} | ${a.body}`),phone:mineAlerts.filter(a=>a.to==='phone').map(a=>`${a.s} ${a.title} | ${a.body}`)})}
 log({RESULT:kase,build:co===CO.new?'PR':'v1.4.329',usageRequests:usageAsks().filter(r=>r.at>=T0-3000).length,usageRequestsBefore:usageAsks().filter(r=>r.at<T0-3000).length,modelRequests:asks().filter(r=>r.at>=T0-3000).length,desktop:alerts.filter(a=>a.to==='desktop').length,phone:alerts.filter(a=>a.to==='phone').length,couldNotFinish:alerts.filter(a=>/couldn't finish/.test(a.title)).length,noticesRefusedBySystem:of('noticeFailed').length})}
async function openList(name){await click(byText('Automations'),'Automations');await click(byText(name),name,15000);await sleep(1800)}
const picture=async(j,as)=>{await openList(j.name).catch(e=>log({list:e.message}));log({runList:(await run('document.body.innerText')).replace(/\s+/g,' ').slice(0,900)});await shot(as)}
const grace=30
async function saveAccounts(){const A=`window.api.${P}Accounts`
 for(const tag of ['one','two']){const c=of('link').length;await run(`window.r=null;${A}.add({runtime:'host'}).then(()=>window.r='ok',e=>window.r='no: '+String(e.message||e).slice(0,200));true`)
  await until(()=>of('link').length>c,25000,40,'sign-in page');await sleep(200);fs.writeFileSync(h+'/approve',tag);log({signedIn:tag,r:await until(()=>run('window.r'),25000)})}
 const l=await run(`${A}.list().then(x=>({active:x.activeAccountId,all:x.accounts.map(a=>[a.id,a.email??a.emailAddress??a.label??''])}))`),one=l.all.find(a=>/one/.test(a[1]))??l.all[0];if(l.active!==one[0])await run(`${A}.select({accountId:${J(one[0])}}).then(()=>true)`)
 let wrote=0;if(P==='codex'){fs.writeFileSync(h+'/.codex/config.toml',toml2);for(const e of fs.readdirSync(h+'/data/codex-accounts')){const f=`${h}/data/codex-accounts/${e}/home`;if(fs.existsSync(f)&&!(fs.existsSync(f+'/config.toml')&&/"mock"/.test(fs.readFileSync(f+'/config.toml','utf8')))){fs.writeFileSync(f+'/config.toml',toml2);wrote++}}}
 log({accounts:l.all.map(a=>a[1]),selected:one[1],configWritten:wrote});await sleep(1500)}
// The app's own entry every event source (Slack, GitHub, webhook, Telegram) hands its events to, found in the running app.
async function sendEvent(j,no,subject=no){const main=await attach(inspPort);try{if(!await main.run('!!globalThis.__qaEntry')){const proto=(await main.call('Runtime.evaluate',{expression:'Object.prototype'})).result.objectId,all=(await main.call('Runtime.queryObjects',{prototypeObjectId:proto})).objects.objectId
  const r=await main.call('Runtime.callFunctionOn',{objectId:all,functionDeclaration:`function(){for(const o of this){try{if(Object.hasOwn(o,'host')&&typeof o.runForEvent==='function'&&typeof o.host?.controller?.runForEvent==='function'){globalThis.__qaEntry=o;return true}}catch{}}return false}`,returnByValue:true});await main.call('Runtime.releaseObject',{objectId:all}).catch(()=>{});if(r.result?.value!==true)throw Error('event entry not found')}
 const ev={triggerId:j.on[0].id,source:'telegram',event:'message',key:'garden:'+no,subject:'telegram:900100:-500:'+subject,occurredAt:Date.now(),actor:'Example person',place:'Garden group',text:`QAEVT${no} the moss looks dry`}
 await main.run(`(globalThis.__qaEntry.runForEvent(${J(j.id)},${J(ev)}).catch(e=>console.warn('qa event',e.message)),true)`);sentEvents.push(no);log({EVENT:no,subject,s:S(Date.now())});await sleep(900);await look().catch(()=>{})}finally{await main.close()}}
// ---- the cases
const one=(sec)=>fire=>({from:fire-3,at:fire+sec})
const RULE=[{id:'garden',source:'telegram',event:'message'}],home=()=>bots.Fern.home
const hears=()=>rpc('bots.update',{botId:bots.Fern.id,updates:{telegramBots:[{telegramBotId:'900100',botUsername:'example_garden_bot',ownerTelegramUserId:'42',ownerName:'Example person'}]}})
// A scheduled run in the Home Chat meets the limit; the event automation of the same bot is ready beside it.
async function stand(sec,opt={}){const f=await begin(opt.letters??['A'],opt.world??one(sec),opt);await hears();const v=await job('V',null,RULE);if(opt.also)await opt.also(f);if(opt.until)await opt.until();else await watchTo(refused(jobs[0]),240,5);mid('at the limit');return [f,v]}
const allEnd=async(max=260)=>{await watchTo(()=>runs().filter(r=>jobs.some(j=>j.id===r.automationId)).every(r=>FINAL.test(r.status)),max,45);mid('end')}
const button=(re,scope='body')=>`[...document.querySelectorAll('${scope} button')].filter(${shown}).find(b=>!b.disabled&&${re}.test((b.getAttribute('aria-label')??'')+'|'+b.innerText.trim()))`
const look1=async what=>log({CHAT:what,card:await run(`document.querySelector('[data-native-chat-usage-card]')?.innerText.replace(/\\s+/g,' ')`),queue:await run(`document.querySelector('[data-native-chat-queue]')?.innerText.replace(/\\s+/g,' ').slice(0,300)`)})
const chat=async()=>{sid=home();await open('Fern');await sleep(1200)}
const CASES={
 async hold(){const [f,v]=await stand(270);for(const n of [1,2,3,4,5])await sendEvent(v,n);await sendEvent(v,6,6);await sendEvent(v,7,6);await watchTo(when(f+225),300);mid('all events are in');await chat();await look1('waiting');await shot('waiting');await watchTo(when(f+270),120);await allEnd()},
 async holdrestart(){const [f,v]=await stand(270);for(const n of [1,2,3])await sendEvent(v,n);await sendEvent(v,6,6);mid('before the restart');await quit();await launch();for(const n of [4,5])await sendEvent(v,n);await sendEvent(v,7,6);await watchTo(when(f+240),300);mid('after the restart, still waiting');await watchTo(when(f+270),120);await allEnd()},
 async manual(){const [f,v]=await stand(1500,{first:saveAccounts,world:fire=>({from:fire-3,at:fire+1500,only:'one'})});await sendEvent(v,1);await sendEvent(v,2);await watchTo(when(Date.now()/1000+15),30);mid('two events are in');await chat();await look1('before the pick')
  const A=`window.api.${P}Accounts`;await run(`${A}.list().then(x=>${A}.select({accountId:x.accounts.find(a=>/two/.test(a.email??a.emailAddress??a.label??'')).id})).then(()=>true)`);log({PICKED:'two',s:S(Date.now())});const go=button('/\\|Continue$/','[data-native-chat-usage-card]');await until(()=>at(go),100000,500,'Continue button');mid('second account picked, Continue is there');await look1('after the pick');await shot('continue');await click(go,'Continue');log({PRESSED_CONTINUE:S(Date.now())});await allEnd(200)},
 async typed(){const [f,v]=await stand(270);await sendEvent(v,1);await sendEvent(v,2);await watchTo(when(Date.now()/1000+12),30);mid('two events are in');await chat();const s=S(Date.now());await say('QATYPED how are the ferns doing');log({TYPED:s});await watchTo(()=>lines('requests').some(r=>r.job==='T'),25,8);mid('after the typed message');await look1('after the typed message');await watchTo(when(f+270),300);await allEnd()},
 async cancelled(){const [f,v]=await stand(210);await sendEvent(v,1,1);await sendEvent(v,2,1);await watchTo(when(Date.now()/1000+10),30);const c=cutOf(home());log({CANCEL:'A',s:S(Date.now()),r:await rpc('agentSession.cancelUsageLimitContinue',c).then(()=>'ok',e=>e.message)});await watchTo(final(jobs[0]),40,10);mid('cancelled');await watchTo(when(f+210),300);await allEnd()},
 async settingoff(){const [f,v]=await stand(210,{auto:false});await sendEvent(v,1,1);await sendEvent(v,2,1);await sendEvent(v,3,3);await watchTo(when(Date.now()/1000+15),30);mid('three events are in');await watchTo(when(f+210),300);await allEnd()},
 async sched(){let f0;const [f,v]=await stand(245,{letters:['E'],also:async f=>{f0=f;await job('A',cron(f,1,2,3,7,9).replace(/^/,''))}});await sendEvent(v,1);await watchTo(when(f+215),300);mid('due three times behind the event');await watchTo(when(f+245),120);await watchTo(when(f+425),260);await allEnd(120)},
 async newhome(){const [f,v]=await stand(240);await sendEvent(v,1);await watchTo(when(Date.now()/1000+10),30);mid('one event waits');homes2.push(home());await chat();await say('/new');await sleep(4000);let now=(await rpc('bots.chat.open',{botId:bots.Fern.id})).sessionId;log({TYPED_NEW:S(Date.now()),newHome:now!==home()});if(now===home()){now=(await rpc('bots.chat.reset',{botId:bots.Fern.id})).sessionId;log({resetByCall:now!==home()})}bots.Fern.home=now;homes2.push(now);await watchTo(when(Date.now()/1000+15),30);mid('after /new');await watchTo(when(f+240),300);await allEnd()},
 async asleep(){const [f,v]=await stand(200);const ws=recordOf(home()).location?.workspaceId;log({SLEEP:await rpc('worktree.sleep',{worktree:'id:'+ws}).then(r=>J(r).slice(0,120),e=>e.message)});await sleep(2500);await sendEvent(v,1);await watchTo(when(Date.now()/1000+20),40);mid('event into the sleeping workspace');await watchTo(when(f+200),300);await allEnd(150)},
 async closed(){const [f,v]=await stand(200);log({CLOSE:await rpc('agentSession.close',{sessionId:home()}).then(()=>'ok',e=>e.message)});await sleep(2500);await sendEvent(v,1,1);await sendEvent(v,2,1);await watchTo(when(Date.now()/1000+20),40);mid('events into the closed chat');await watchTo(when(f+200),300);await allEnd(150)},
 async nolimit(){const [f,v]=await stand(0,{world:fire=>({from:fire-3,slow:12}),until:()=>watchTo(()=>rowsFor(jobs[0])[0]?.status==='dispatched',240,2)});await sendEvent(v,1);await sendEvent(v,2);await sendEvent(v,3,3);await allEnd(120)},
 async failure(){const [f,v]=await stand(0,{world:fire=>({from:fire-3,fail:400,failJob:'A',slow:25,slowJob:'A'}),until:()=>watchTo(()=>rowsFor(jobs[0])[0]?.status==='dispatched',240,2)});await sendEvent(v,1);await sendEvent(v,2);mid('two events behind the turn');await watchTo(final(jobs[0]),120,10);mid('the turn failed');await sendEvent(v,3);await allEnd(90)},
 async stop(){const [f,v]=await stand(0,{world:fire=>({from:fire-3,slow:90,slowJob:'A'}),until:()=>watchTo(()=>rowsFor(jobs[0])[0]?.status==='dispatched',240,2)});await sendEvent(v,1);await sendEvent(v,2);await chat();mid('two events behind the turn');const b=button('/^Stop/');log({STOP:await click(b,'Stop',9000).then(()=>'clicked',e=>e.message),s:S(Date.now())});await watchTo(when(Date.now()/1000+20),40);mid('after Stop');await sendEvent(v,3);await allEnd(100)}}
const answered=async()=>{await watchTo(()=>jobs.every(j=>talk(sidOf(j)).some(x=>x.startsWith('assistant:QAANSWER'))),200,grace);await watchTo(final(...jobs),20)}
async function T(){await CASES[W]();await look().catch(()=>{});sum()}

if(P==='iso'){ // before any app: shells, names, network and the guard itself
 const sh=mac?'/bin/zsh':'/bin/bash',bad=AG.filter(a=>spawnSync(sh,['-ilc','command -v '+a],{env,encoding:'utf8'}).stdout.trim().split('\n').at(-1)!==bin+'/'+a)
 const out=await new Promise(r=>net.connect({host:'1.1.1.1',port:443,timeout:4000}).on('error',e=>r(e.code)).on('timeout',()=>r('timeout')).on('connect',()=>r('CONNECTED')))
 fs.mkdirSync(h+'/outside');fs.writeFileSync(h+'/outside/codex',`#!/bin/sh\ntouch ${h}/ESCAPED\n`,{mode:0o755})
 const g=spawnSync(process.execPath,['-r',q+'/guard.cjs','-e',`const c=require('child_process');c.spawnSync('${h}/outside/codex',['--version']);c.spawn('${h}/outside/codex',['--version']).on('exit',()=>{try{c.execFileSync('/usr/bin/security',['list-keychains'])}catch(e){console.log('security',e.status)}})`],{env,encoding:'utf8'})
 const blocked=of('lookup').filter(e=>!e.own).length,ok=!bad.length&&out!=='CONNECTED'&&blocked===3&&!fs.existsSync(h+'/ESCAPED')&&/security 44/.test(g.stdout)
 log({isolationBeforeAnyApp:ok,agentNames:AG.length,namesNotOurs:bad,outside:out,guardSelfTestBlocked:blocked,guardOut:g.stdout.slice(0,200)+g.stderr.slice(0,300),realHomeAgents:['.claude','.codex','.gemini'].filter(x=>fs.existsSync(process.env.HOME+'/'+x))});process.exit(ok?0:1)}
let rc=0
process.on('uncaughtException',e=>{log({driverError:'crash '+e.message.slice(0,300)});for(const r of [...mine(),...kids])try{process.kill(r.pid,'SIGKILL')}catch{};process.exit(5)})
try{
 if(!mac){ // A bus of its own that can start nothing, and a real keyring on it that is empty.
  fs.writeFileSync(h+'/bus.conf',`<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">\n<busconfig><type>session</type><listen>unix:path=${h}/run/bus</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>`)
  kids.push(spawn('/usr/bin/dbus-daemon',['--config-file='+h+'/bus.conf','--nofork'],{env,stdio:'ignore'}));await until(()=>fs.existsSync(h+'/run/bus'),8000)
  const k=spawn('/usr/bin/gnome-keyring-daemon',['--unlock','--components=secrets','--foreground'],{env,stdio:['pipe','ignore','ignore']});kids.push(k);k.stdin.end('invented\n');await sleep(700)
  kids.push(spawn('/usr/bin/Xvfb',[env.DISPLAY,'-screen','0','1280x800x24','-nolisten','tcp','-ac'],{stdio:'ignore'}));await sleep(900)
  fs.writeFileSync(h+'/dunstrc','[global]\nfont = DejaVu Sans 11\nwidth = 420\norigin = top-right\noffset = 20x20\nword_wrap = yes\nformat = "<b>%s</b>\\n%b"\nframe_width = 1\n[urgency_normal]\nbackground = "#222222"\nforeground = "#ffffff"\ntimeout = 12\n')
  const du=spawn('/usr/bin/dunst',['-conf',h+'/dunstrc','-print'],{env,stdio:['ignore',fs.openSync(h+'/dunst.log','a'),fs.openSync(h+'/dunst.log','a')]});kids.push(du);await sleep(900);log({ownKeyring:k.exitCode===null,ownNotificationService:du.exitCode===null})}
 kids.push(spawn(process.execPath,[q+'/mock.mjs',String(mport),h],{stdio:'ignore'}));await until(()=>lines('requests').some(r=>r.listening),8000)
 await Promise.race([T(),sleep(1140000).then(()=>{throw Error('case took over 19 minutes')})])
}catch(e){rc=4;log({driverError:e.message.slice(0,500)});try{log({page:(await run('document.body.innerText')).replace(/\s+/g,' ').slice(0,1500)});await shot('error');log({requests:lines('requests').filter(r=>!r.other).slice(-12)})}catch{}}
if(app)await quit().catch(()=>{})
fs.writeFileSync(`${process.env.OUT_DIR}/${build}-${kase}.requests`,clean(lines('requests').filter(r=>!r.other).map(J).join('\n')))
fs.writeFileSync(`${process.env.OUT_DIR}/${build}-${kase}.app`,clean(fs.existsSync(h+'/app.log')?fs.readFileSync(h+'/app.log','utf8').split('\n').filter(l=>!/dbus\/|gvt1/.test(l)).join('\n').slice(-60000):''))
clearInterval(watch);const c={};for(const e of of('lookup')){const k=`${e.kind}:${e.lookup}:${e.own?'own':'turned away'}`;c[k]=(c[k]??0)+1}
const refusedNet={};for(const r of lines('requests'))if(r.refused)refusedNet[r.refused]=(refusedNet[r.refused]??0)+1
const rest=mine().filter(r=>!kids.some(k=>k.pid===r.pid));log({lookups:c,notOurProgramsSeen:[...foreign.values()],refusedByMock:refusedNet,broken:lines('requests').filter(r=>r.broken).slice(0,3),launches,proofs,seconds:Math.round((Date.now()-T00)/1000),processesToEnd:rest.length})
for(const r of [...rest,...kids])try{process.kill(r.pid,'SIGKILL')}catch{}
if(rc)console.log(clean(fs.existsSync(h+'/app.log')?fs.readFileSync(h+'/app.log','utf8').slice(-5000):''))
process.exit(rc)
