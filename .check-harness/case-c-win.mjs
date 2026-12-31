#!/usr/bin/env node
/**
 * Follow-up Case C (Windows):
 * Two Claude account switches in a row while 4 background terminals restart (Z -> B -> C).
 * - Keep (3x): none goes on to C.
 * - Move all (3x): all 4 move to C with same conversation IDs.
 * Detects Switch 1 stop from outside by exact initial claude.exe PIDs (!isPidAlive(pid))
 * rather than waiting for a signal-driven "stopping" log line.
 */
import fs from 'node:fs'
import path from 'node:path'
import {
  BUILD_LABEL,
  OUT_DIR,
  WORK_DIR,
  OrcaApp,
  addGitWorktree,
  initGitRepo,
  isPidAlive,
  log,
  readJsonl,
  sleep,
  waitFor
} from './lib-orca.mjs'

function copyIfExists(src, dst) {
  try {
    if (fs.existsSync(src)) fs.copyFileSync(src, dst)
  } catch {}
}

async function runCaseCTrial(secondAction, iter) {
  const trialName = `case-c-${secondAction}-${iter}`
  const runDir = path.join(WORK_DIR, 'runs', trialName)
  fs.rmSync(runDir, { recursive: true, force: true })
  const repoDir = path.join(runDir, 'repo')
  const bgWt = path.join(runDir, 'wt-bg')
  initGitRepo(repoDir)
  addGitWorktree(repoDir, bgWt, 'bg-branch')

  const app = new OrcaApp(runDir, {
    repos: [repoDir],
    settings: {
      claudeAccountSwitchRunningSessions: 'restart'
    },
    extraEnv: {
      CHECK_CLAUDE_STOP_DELAY_MS: '0'
    }
  })

  try {
    app.prepareDirs()
    app.seedOrcaData({
      repos: [repoDir],
      claudeAccounts: [
        { tag: 'z', id: 'claude-acct-z', email: 'claude-z@example.invalid', name: 'Claude Z' },
        { tag: 'b', id: 'claude-acct-b', email: 'claude-b@example.invalid', name: 'Claude B' },
        { tag: 'c', id: 'claude-acct-c', email: 'claude-c@example.invalid', name: 'Claude C' }
      ],
      activeClaudeId: 'claude-acct-z'
    })
    await app.start()

    const claudeLog = path.join(runDir, 'claude-events.jsonl')
    const createdTerms = []
    for (let i = 0; i < 4; i++) {
      const t = await app.launchAgent('claude', {
        worktreeDir: bgWt,
        surface: 'terminal',
        presentation: 'background'
      })
      createdTerms.push(t)
    }

    await waitFor(
      () => readJsonl(claudeLog).filter((e) => e.event === 'start' && e.account === 'Z').length >= 4,
      45_000,
      200,
      '4 Claude terminals started on Z'
    )
    const hostProof = app.verifyTerminalHost()

    for (let i = 0; i < createdTerms.length; i++) {
      await app.sendTerminal(createdTerms[i], `Turn 1 pane ${i}\r`)
    }
    await waitFor(
      () => readJsonl(claudeLog).filter((e) => e.event === 'hook' && e.eventName === 'Stop' && e.account === 'Z').length >= 8,
      45_000,
      200,
      '4 Claude terminals finished turn 1 on Z'
    )

    const initialStarts = readJsonl(claudeLog).filter((e) => e.event === 'start' && e.account === 'Z')
    const initialConvIds = new Set(initialStarts.map((e) => e.conversationId))
    const initialPids = initialStarts.map((e) => e.pid).filter((p) => Number.isFinite(Number(p)))

    // Switch 1: Z -> B (restart unheld background terminals)
    const stateBefore1 = await app.page.evaluate(() => window.api.claudeAccounts.list({ runtime: 'host' }))
    const switch1At = Date.now()
    const stateAfter1 = await app.page.evaluate(() => window.api.claudeAccounts.select({ accountId: 'claude-acct-b', runtime: 'host' }))
    const accountSelectedBAt = Date.now()
    const sw1 = app.page.evaluate(
      ({ b, a }) =>
        window.api.claudeAccounts.moveUnheldRunningSessions({
          change: {
            target: { runtime: 'host' },
            before: { state: b, accountId: 'claude-acct-z' },
            after: { state: a, accountId: 'claude-acct-b' },
            runningSessions: 'restart'
          },
          heldPtyIds: []
        }),
      { b: stateBefore1, a: stateAfter1 }
    )

    // Detect Switch 1 in-flight stop externally by exact initial PID exit (or first B start).
    const firstStopInfo = await waitFor(
      () => {
        for (const pid of initialPids) {
          if (!isPidAlive(pid)) return { reason: 'pid_exited', pid, t: Date.now() }
        }
        const bEv = readJsonl(claudeLog).find((e) => e.event === 'start' && e.account === 'B')
        if (bEv) return { reason: 'b_started', pid: bEv.pid, t: Date.now() }
        return null
      },
      25_000,
      50,
      `first initial claude.exe PID gone during switch 1 (pids=${initialPids.join(',')})`
    )
    const firstPidGoneAt = firstStopInfo.t
    await sleep(200)

    // Switch 2: B -> C with either 'keep' or 'restart'
    const switch2At = Date.now()
    const stateAfter2 = await app.page.evaluate(() => window.api.claudeAccounts.select({ accountId: 'claude-acct-c', runtime: 'host' }))
    const accountSelectedCAt = Date.now()
    const sw2 = app.page.evaluate(
      ({ b, a, act }) =>
        window.api.claudeAccounts.moveUnheldRunningSessions({
          change: {
            target: { runtime: 'host' },
            before: { state: b, accountId: 'claude-acct-b' },
            after: { state: a, accountId: 'claude-acct-c' },
            runningSessions: act
          },
          heldPtyIds: []
        }),
      { b: stateAfter1, a: stateAfter2, act: secondAction }
    )
    await Promise.all([sw1.catch(() => null), sw2.catch(() => null)])

    if (secondAction === 'restart') {
      await waitFor(
        () => {
          const evs = readJsonl(claudeLog)
          const startsC = evs.filter((e) => e.event === 'start' && e.account === 'C')
          const uniqueConvs = new Set(startsC.map((e) => e.conversationId))
          return uniqueConvs.size >= 4
        },
        45_000,
        250,
        'all 4 Claude terminals moved to C'
      ).catch(() => {})
      await sleep(2000)
    } else {
      await sleep(8000)
    }

    const evs = readJsonl(claudeLog)
    const startsOnC = evs.filter((e) => e.event === 'start' && e.account === 'C')
    const startsOnB = evs.filter((e) => e.event === 'start' && e.account === 'B')
    const uniqueConvsOnC = [...new Set(startsOnC.map((e) => e.conversationId))]
    const allCMatchedInitial = uniqueConvsOnC.every((id) => initialConvIds.has(id))
    const byConv = {}
    for (const cid of initialConvIds) {
      byConv[cid] = evs
        .filter((e) => e.event === 'start' && e.conversationId === cid)
        .map((e) => ({ account: e.account, pid: e.pid, resumed: e.resumed, t: e.t }))
    }

    const firstStartOnBAt = startsOnB[0]?.t ?? null
    const firstReplyOnBAt = evs.find((e) => e.event === 'hook' && e.eventName === 'Stop' && e.account === 'B')?.t ?? null
    const firstStartOnCAt = startsOnC[0]?.t ?? null
    const firstReplyOnCAt = evs.find((e) => e.event === 'hook' && e.eventName === 'Stop' && e.account === 'C')?.t ?? null

    const timings = {
      limitErrorAt: switch1At,
      switch1At,
      accountSelectedAt: accountSelectedBAt,
      accountSelectedBAt,
      firstPidGoneAt,
      firstPidGone: firstStopInfo,
      switch2At,
      accountSelectedCAt,
      firstStartOnBAt,
      firstReplyOnBAt,
      firstStartOnCAt,
      firstReplyOnCAt,
      switch1ToFirstPidGoneMs: firstPidGoneAt - switch1At,
      switch1ToFirstStartOnBMs: firstStartOnBAt ? firstStartOnBAt - switch1At : null,
      switch2ToFirstStartOnCMs: firstStartOnCAt ? firstStartOnCAt - switch2At : null
    }

    const pass =
      secondAction === 'keep'
        ? startsOnC.length === 0 && startsOnB.length >= 1 && hostProof.ok !== false
        : uniqueConvsOnC.length === 4 && allCMatchedInitial && hostProof.ok !== false

    const res = {
      trialName,
      build: BUILD_LABEL,
      os: process.platform,
      secondAction,
      pass,
      initialPids,
      initialConvCount: initialConvIds.size,
      startsOnBCount: startsOnB.length,
      startsOnCCount: startsOnC.length,
      uniqueConvsOnCCount: uniqueConvsOnC.length,
      allCMatchedInitial,
      byConv,
      timings,
      hostProof
    }
    fs.writeFileSync(path.join(OUT_DIR, `${trialName}.json`), JSON.stringify(res, null, 2), 'utf8')
    log(
      `[${trialName}] pass=${pass} firstGone=${firstStopInfo.reason}(pid=${firstStopInfo.pid},+${timings.switch1ToFirstPidGoneMs}ms) startsB=${startsOnB.length} startsC=${startsOnC.length} uniqueC=${uniqueConvsOnC.length}/4`
    )
    return res
  } finally {
    await app.stop()
    copyIfExists(path.join(runDir, 'claude-events.jsonl'), path.join(OUT_DIR, `${trialName}-events.jsonl`))
    copyIfExists(path.join(runDir, 'electron-stderr.log'), path.join(OUT_DIR, `${trialName}-app.log`))
  }
}

async function main() {
  const results = []
  for (const secondAction of ['keep', 'restart']) {
    for (let i = 1; i <= 3; i++) {
      try {
        results.push(await runCaseCTrial(secondAction, i))
      } catch (err) {
        log(`[case-c-${secondAction}-${i}] ERROR: ${err.stack || err}`)
        const failObj = {
          trialName: `case-c-${secondAction}-${i}`,
          build: BUILD_LABEL,
          os: process.platform,
          secondAction,
          pass: false,
          error: String(err)
        }
        fs.writeFileSync(path.join(OUT_DIR, `case-c-${secondAction}-${i}.json`), JSON.stringify(failObj, null, 2), 'utf8')
        results.push(failObj)
      }
    }
  }

  const passed = results.filter((r) => r.pass).length
  const summary = {
    suite: 'case-c-windows',
    build: BUILD_LABEL,
    os: process.platform,
    passed,
    total: results.length,
    results: results.map((r) => ({
      trialName: r.trialName,
      secondAction: r.secondAction,
      pass: r.pass,
      startsOnBCount: r.startsOnBCount ?? 0,
      startsOnCCount: r.startsOnCCount ?? 0,
      uniqueConvsOnCCount: r.uniqueConvsOnCCount ?? 0,
      timings: r.timings || null,
      error: r.error || null
    }))
  }
  fs.writeFileSync(path.join(OUT_DIR, 'summary-case-c-win.json'), JSON.stringify(summary, null, 2), 'utf8')
  log(`Windows Case C finished: ${passed}/${results.length}`)
  process.exit(passed === results.length ? 0 : 1)
}

void main()
