/* Diagnosis, not judged: program pages of an idle service in the real app. */
import fs from 'node:fs'
import { spawnSync } from 'node:child_process'
import * as d from './drive.mjs'
const { step, sleep } = d, ARM = d.ARM, HERE = d.HERE
const root = (c) => spawnSync('sudo', ['bash', '-c', c], { encoding: 'utf8', maxBuffer: 1 << 28 }).stdout
d.profile(); d.policy(ARM === 'node' ? 'node' : 'bun')
await step('idle pages', async (n) => {
  await d.start(); await d.openProject(); await d.term().waitFor({ timeout: 30000 }); await sleep(2500); await d.clear()
  while ((await d.tabs().count()) < 5) await d.newTerminal()
  await d.quit(); d.stopDaemon()
  root(`sync; echo 3 > /proc/sys/vm/drop_caches; mount -t debugfs none /sys/kernel/debug 2>/dev/null; echo ${process.env.AROUND} > /sys/kernel/debug/fault_around_bytes`)
  n.around = root('cat /sys/kernel/debug/fault_around_bytes').trim()
  await d.start(); await d.openProject.quick(); await sleep(3000)
  while ((await d.tabs().count()) < 5) await d.newTerminal()
  const w = d.wantArm(ARM === 'node' ? 'node' : 'bun')
  const look = (label) => fs.writeFileSync(`${d.OUT}/pages-${label}.txt`, root(`python3 -I ${HERE}/pages.py ${w.pid} ${w.exe} ${d.OUT}/pages-${label}.json x; grep -E 'Rss|Pss:|Anonymous' /proc/${w.pid}/smaps_rollup; cat /proc/${w.pid}/stat`))
  await sleep(60000); look('idle60')
  // What an idle minute really uses: forget "referenced", wait, read it back.
  root(`echo 1 > /proc/${w.pid}/clear_refs`); await sleep(60000)
  fs.writeFileSync(`${d.OUT}/referenced.txt`, root(`cat /proc/${w.pid}/smaps`))
  await d.newTerminal(); await d.run(`python3 ${HERE}/colour.py 1 200000`, 60000); await sleep(3000); look('work')
  fs.writeFileSync(`${d.OUT}/referenced-work.txt`, root(`cat /proc/${w.pid}/smaps`))
})
await d.quit().catch(() => {}); d.stopDaemon(); process.exit(0)
