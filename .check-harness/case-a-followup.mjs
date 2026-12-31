#!/usr/bin/env node
/**
 * Follow-up Case A (chat, Linux & Mac):
 * - On hourly build: unchanged-chat (3x) and fnm-ssh-chat (3x), waiting up to 90 s.
 * - On released v1.4.329 (--mode v14329): unchanged-chat (3x), waiting up to 90 s.
 * Records exact timestamps: limitErrorAt, accountSelectedAt, firstStartOnBAt, firstReplyOnBAt,
 * plus full app stderr, inspector events, and stand-in logs for every trial.
 */
import fs from 'node:fs'
import path from 'node:path'
import {
  BUILD_LABEL,
  OUT_DIR,
  WORK_DIR,
  OrcaApp,
  initGitRepo,
  log,
  readJsonl,
  seedAntigravityAccounts,
  sleep,
  waitFor
} from './lib-orca.mjs'

const isV14329 =
  process.argv.includes('--mode') && process.argv[process.argv.indexOf('--mode') + 1] === 'v14329'

function copyIfExists(src, dst) {
  try {
    if (fs.existsSync(src)) fs.copyFileSync(src, dst)
  } catch {}
}

async function runChatTrial({ trialName, envMutation }) {
  const runDir = path.join(WORK_DIR, 'runs', `followup-a-${trialName}`)
  fs.rmSync(runDir, { recursive: true, force: true })
  const repoDir = path.join(runDir, 'repo')
  initGitRepo(repoDir)

  const app = new OrcaApp(runDir, {
    repos: [repoDir],
    withInspector: true,
    enableLoginShell: true,
    inheritShellEnv: true,
    nativeChatAgy: true,
    surface: 'chat'
  })

  try {
    app.prepareDirs()
    app.seedOrcaData({ repos: [repoDir] })
    fs.writeFileSync(
      path.join(runDir, 'shell-mode.txt'),
      envMutation === 'fnm-ssh' ? 'fnm-rotate\n' : 'base\n',
      'utf8'
    )
    fs.writeFileSync(
      path.join(runDir, 'scenario.json'),
      JSON.stringify({
        accounts: {
          A: { limitOnTrigger: true, limitResetText: '96h0m0s' },
          B: { limitOnTrigger: false }
        }
      }),
      'utf8'
    )

    await app.start()

    const ids = await seedAntigravityAccounts(
      app,
      [
        { tag: 'a', sub: 'sub-a', name: 'Acct A' },
        { tag: 'b', sub: 'sub-b', name: 'Acct B' }
      ],
      'a'
    )

    // Ensure initial login-shell capture has settled WITHOUT calling hydrateShellPath (preflight.refreshAgents).
    let bootCap = await app.inspector
      .waitEvent((e) => e.event === 'shellEnvCaptured', 4_000, 0, 'boot shellEnvCaptured')
      .catch(() => null)
    if (!bootCap) {
      await app.page.evaluate(() => window.api?.rateLimits?.refresh?.()).catch(() => {})
      bootCap = await app.inspector
        .waitEvent((e) => e.event === 'shellEnvCaptured', 4_000, 0, 'rateLimits shellEnvCaptured')
        .catch(() => null)
    }
    if (!bootCap) {
      await app.rpc('agentSession.modelCatalog', { worktree: `path:${repoDir}`, agent: 'antigravity' }).catch(() => {})
      bootCap = await app.inspector
        .waitEvent((e) => e.event === 'shellEnvCaptured', 4_000, 0, 'modelCatalog shellEnvCaptured')
        .catch(() => null)
    }

    const lastWarmCap = [...app.inspector.events].reverse().find((e) => e.event === 'shellEnvCaptured')
    const warmAt = lastWarmCap?.attemptedAt || Date.now()
    const revBefore = typeof lastWarmCap?.rev === 'number' ? lastWarmCap.rev : null

    const agyLog = path.join(runDir, 'agy-events.jsonl')
    const holdId = `hold-${trialName}`

    // Wait until ~7.8s into the 10s TTL so launchAgent reuses the cached capture and TTL expires shortly after readHoldStart.
    const elapsedBeforeLaunch = Date.now() - warmAt
    if (elapsedBeforeLaunch < 7_800) {
      await sleep(7_800 - elapsedBeforeLaunch)
    }

    const startIdx = app.inspector.events.length
    await app.inspector.armHold({ id: holdId, kind: 'usage', ms: 15_000 })
    const launched = await app.launchAgent('antigravity', {
      worktreeDir: repoDir,
      surface: 'chat',
      prompt: 'Hello TRIGGER_LIMIT'
    })

    const hitEv = await waitFor(
      () => readJsonl(agyLog).find((e) => e.event === 'session/quota_refusal' && e.account === 'A'),
      30_000,
      150,
      'agy chat quota refusal on A'
    )
    const convId = hitEv.sessionId
    const limitErrorAt = hitEv.t

    const holdStartEv = await app.inspector.waitEvent(
      (e) => e.event === 'readHoldStart' && e.id === holdId,
      20_000,
      startIdx,
      'readHoldStart'
    )
    const holdStartAt = holdStartEv.hit.t

    if (envMutation === 'unchanged') {
      fs.writeFileSync(path.join(runDir, 'shell-mode.txt'), 'base\n', 'utf8')
    } else if (envMutation === 'fnm-ssh') {
      fs.writeFileSync(path.join(runDir, 'shell-mode.txt'), 'fnm-rotate\n', 'utf8')
    }

    // Wait until 10.4s past the most recent shell capture so the 10s TTL is definitely stale.
    const latestCapBefore = [...app.inspector.events].reverse().find((e) => e.event === 'shellEnvCaptured')
    const capBaseAt = latestCapBefore?.attemptedAt || warmAt
    const untilTtl = capBaseAt + 10_400 - Date.now()
    if (untilTtl > 0 && untilTtl < 11_500) {
      await sleep(untilTtl)
    }

    const beforeCapIdx = app.inspector.events.length
    await app.page.evaluate(() => window.api?.rateLimits?.refresh?.()).catch(() => {})
    let capHit = await app.inspector
      .waitEvent((e) => e.event === 'shellEnvCaptured', 4_000, beforeCapIdx, 'shellEnvCaptured (rateLimits)')
      .catch(() => null)
    if (!capHit) {
      await app.rpc('agentSession.modelCatalog', { worktree: `path:${repoDir}`, agent: 'antigravity' }).catch(() => {})
      capHit = await app.inspector
        .waitEvent((e) => e.event === 'shellEnvCaptured', 4_000, beforeCapIdx, 'shellEnvCaptured (modelCatalog)')
        .catch(() => null)
    }
    const shellCaptureAt = capHit?.hit?.t ?? null

    await sleep(250)
    await app.inspector.releaseHold()
    const holdEndEv = await app.inspector
      .waitEvent((e) => e.event === 'readHoldEnd' && e.id === holdId, 10_000, startIdx, 'readHoldEnd')
      .catch(() => null)
    const holdReleaseAt = holdEndEv?.hit?.t ?? Date.now()

    // Wait up to 90 s for Account B continuation, recording exact timestamps along the way.
    let accountSelectedAt = null
    let firstStartOnBAt = null
    let firstReplyOnBAt = null
    let bReplyEv = null

    const waitDeadline = Date.now() + 90_000
    while (Date.now() < waitDeadline) {
      const inspSlice = app.inspector.events.slice(startIdx)
      if (accountSelectedAt === null) {
        const selEv = inspSlice.find((e) => e.event === 'selectAccount' && e.accountId === ids.b)
        if (selEv) {
          accountSelectedAt = selEv.t
        } else {
          const agyList = await app.rpc('accounts.antigravityList', { runtime: 'host' }).catch(() => null)
          if (agyList?.selectedAccountId === ids.b) {
            accountSelectedAt = Date.now()
          }
        }
      }
      const evs = readJsonl(agyLog)
      if (firstStartOnBAt === null) {
        const bStart = evs.find((e) => e.account === 'B' && e.t >= limitErrorAt)
        if (bStart) firstStartOnBAt = bStart.t
      }
      const bRep = evs.find((e) => e.event === 'session/reply' && e.account === 'B' && e.t >= limitErrorAt)
      if (bRep) {
        bReplyEv = bRep
        firstReplyOnBAt = bRep.t
        break
      }
      await sleep(250)
    }

    // Brief settle to detect any duplicate continuation on B.
    await sleep(1500)
    const allEvs = readJsonl(agyLog)
    const bReplies = allEvs.filter((e) => e.event === 'session/reply' && e.account === 'B' && e.t >= limitErrorAt)
    const bCount = bReplies.length
    const continuedOnB = Boolean(bReplyEv)
    const bConvId = bReplyEv?.sessionId || null

    if (accountSelectedAt === null) {
      const selEv = app.inspector.events.slice(startIdx).find((e) => e.event === 'selectAccount' && e.accountId === ids.b)
      if (selEv) accountSelectedAt = selEv.t
    }
    const agyListFinal = await app.rpc('accounts.antigravityList', { runtime: 'host' }).catch(() => null)
    const selectedAfter = agyListFinal?.selectedAccountId || null
    if (accountSelectedAt === null && selectedAfter === ids.b) {
      accountSelectedAt = Date.now()
    }

    const inspAfter = app.inspector.events.slice(startIdx)
    const shellCapEvents = inspAfter.filter((e) => e.event === 'shellEnvCaptured')
    const stillValidEvents = inspAfter.filter((e) => e.event === 'stillValid')
    const autoBlockEvents = inspAfter.filter((e) => e.event === 'autoBlock')
    const busyDeferEvents = inspAfter.filter((e) => e.event === 'busyDefer')
    const selectAccountEvents = inspAfter.filter((e) => e.event === 'selectAccount')
    const revAfter = [...shellCapEvents].reverse().find((e) => typeof e.rev === 'number')?.rev ?? null
    const revDelta = typeof revBefore === 'number' && typeof revAfter === 'number' ? revAfter - revBefore : null

    let diagOnFailure = null
    if (!continuedOnB) {
      const tabs = await app.rpc('session.tabs.list', { worktree: `path:${repoDir}` }).catch((e) => ({ err: String(e) }))
      const toasts = await app.readToasts().catch(() => [])
      diagOnFailure = {
        launched,
        tabs,
        toasts,
        agyListFinal,
        consoleTail: app.consoleLogs.slice(-40)
      }
    }

    const delta = (ts) => (typeof ts === 'number' && typeof limitErrorAt === 'number' ? ts - limitErrorAt : null)
    const timings = {
      limitErrorAt,
      holdStartAt,
      shellCaptureAt,
      holdReleaseAt,
      accountSelectedAt,
      firstStartOnBAt,
      firstReplyOnBAt,
      holdDurationMs: holdStartAt && holdReleaseAt ? holdReleaseAt - holdStartAt : null,
      limitToSelectMs: delta(accountSelectedAt),
      limitToFirstStartOnBMs: delta(firstStartOnBAt),
      limitToFirstReplyOnBMs: delta(firstReplyOnBAt)
    }

    const pass = continuedOnB && bCount === 1 && Boolean(convId && bConvId === convId) && Boolean(capHit)

    const result = {
      trialName,
      build: BUILD_LABEL,
      os: process.platform,
      surface: 'chat',
      envMutation,
      pass,
      convId,
      bConvId,
      sameConv: Boolean(convId && bConvId === convId),
      continuedOnB,
      bCount,
      revBefore,
      revAfter,
      revDelta,
      selectedAfter,
      acctAId: ids.a,
      acctBId: ids.b,
      shellEnvCapturedSeen: Boolean(capHit),
      timings,
      shellCapEvents,
      stillValidEvents,
      autoBlockEvents,
      busyDeferEvents,
      selectAccountEvents,
      diagOnFailure
    }

    fs.writeFileSync(path.join(OUT_DIR, `followup-a-${trialName}.json`), JSON.stringify(result, null, 2), 'utf8')
    log(
      `[followup-a/${trialName}] pass=${pass} mut=${envMutation} cont=${continuedOnB} bCount=${bCount} rev=${revBefore}->${revAfter} sameConv=${result.sameConv} tSel=${timings.limitToSelectMs}ms tStartB=${timings.limitToFirstStartOnBMs}ms tReplyB=${timings.limitToFirstReplyOnBMs}ms`
    )
    return result
  } finally {
    await app.stop()
    copyIfExists(path.join(runDir, 'electron-stderr.log'), path.join(OUT_DIR, `followup-a-${trialName}-app.log`))
    copyIfExists(path.join(runDir, 'inspector.jsonl'), path.join(OUT_DIR, `followup-a-${trialName}-inspector.jsonl`))
    copyIfExists(path.join(runDir, 'agy-events.jsonl'), path.join(OUT_DIR, `followup-a-${trialName}-agy.jsonl`))
    if (app.consoleLogs.length > 0) {
      fs.writeFileSync(path.join(OUT_DIR, `followup-a-${trialName}-console.log`), `${app.consoleLogs.join('\n')}\n`, 'utf8')
    }
  }
}

async function main() {
  const trials = isV14329
    ? [
        { trialName: 'v14329-unchanged-chat-1', envMutation: 'unchanged' },
        { trialName: 'v14329-unchanged-chat-2', envMutation: 'unchanged' },
        { trialName: 'v14329-unchanged-chat-3', envMutation: 'unchanged' }
      ]
    : [
        { trialName: 'unchanged-chat-1', envMutation: 'unchanged' },
        { trialName: 'unchanged-chat-2', envMutation: 'unchanged' },
        { trialName: 'unchanged-chat-3', envMutation: 'unchanged' },
        { trialName: 'fnm-ssh-chat-1', envMutation: 'fnm-ssh' },
        { trialName: 'fnm-ssh-chat-2', envMutation: 'fnm-ssh' },
        { trialName: 'fnm-ssh-chat-3', envMutation: 'fnm-ssh' }
      ]

  const results = []
  for (const t of trials) {
    try {
      results.push(await runChatTrial(t))
    } catch (err) {
      log(`[followup-a/${t.trialName}] ERROR: ${err.stack || err}`)
      const failObj = {
        trialName: t.trialName,
        build: BUILD_LABEL,
        os: process.platform,
        envMutation: t.envMutation,
        pass: false,
        error: String(err)
      }
      fs.writeFileSync(path.join(OUT_DIR, `followup-a-${t.trialName}.json`), JSON.stringify(failObj, null, 2), 'utf8')
      results.push(failObj)
    }
  }

  const passed = results.filter((r) => r.pass).length
  const summary = {
    suite: isV14329 ? 'case-a-chat-v14329' : 'case-a-chat',
    build: BUILD_LABEL,
    os: process.platform,
    passed,
    total: results.length,
    results: results.map((r) => ({
      trialName: r.trialName,
      pass: r.pass,
      continuedOnB: r.continuedOnB ?? false,
      bCount: r.bCount ?? 0,
      sameConv: r.sameConv ?? false,
      revBefore: r.revBefore ?? null,
      revAfter: r.revAfter ?? null,
      timings: r.timings || null,
      error: r.error || null
    }))
  }
  fs.writeFileSync(path.join(OUT_DIR, 'summary-case-a-chat.json'), JSON.stringify(summary, null, 2), 'utf8')
  log(`Follow-up Case A chat (${BUILD_LABEL}) finished: ${passed}/${results.length}`)
  process.exit(isV14329 ? 0 : passed === results.length ? 0 : 1)
}

void main()
