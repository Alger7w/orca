#!/usr/bin/env node
/**
 * Follow-up Case D (Windows, Claude, automatic switch):
 * - 3x with vim editor open: limit #1 while vim open holds terminal + toast + unsaved text intact;
 *   after closing vim, limit #2 moves terminal to Account B with same conversation ID.
 * - 3x control without any editor: limit #1 moves terminal to Account B directly.
 * Records exact timestamps (limitErrorAt, accountSelectedAt, firstStartOnBAt, firstReplyOnBAt),
 * how each limit was produced, and Orca's observed agentStatus row (proving Orca received it).
 */
import fs from 'node:fs'
import path from 'node:path'
import {
  BUILD_LABEL,
  OUT_DIR,
  WORK_DIR,
  OrcaApp,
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

async function readPaneAgentStatus(app, repoDir, paneKey) {
  const tabs = await app.rpc('session.tabs.list', { worktree: `path:${repoDir}` }).catch(() => null)
  const list = tabs?.tabs || []
  const tab = list.find((t) => t.id === paneKey?.replace(':', '::')) || list[0] || null
  return tab?.agentStatus || null
}

async function runClaudeAutoTrial({ withEditor, iter }) {
  const trialName = withEditor ? `claude-auto-vim-${iter}` : `claude-auto-no-editor-${iter}`
  const runDir = path.join(WORK_DIR, 'runs', `followup-d-${trialName}`)
  fs.rmSync(runDir, { recursive: true, force: true })
  const repoDir = path.join(runDir, 'repo')
  initGitRepo(repoDir)

  const app = new OrcaApp(runDir, {
    repos: [repoDir],
    settings: {
      claudeAccountSwitchRunningSessions: 'restart',
      automaticAccountSwitching: true
    }
  })

  try {
    app.prepareDirs()
    app.seedOrcaData({
      repos: [repoDir],
      claudeAccounts: [
        { tag: 'a', id: 'claude-acct-a', email: 'claude-a@example.invalid', name: 'Claude A' },
        { tag: 'b', id: 'claude-acct-b', email: 'claude-b@example.invalid', name: 'Claude B' }
      ],
      activeClaudeId: 'claude-acct-a'
    })
    await app.start()

    const logFile = path.join(runDir, 'claude-events.jsonl')
    const term = await app.launchAgent('claude', { worktreeDir: repoDir, surface: 'terminal' })

    const startA = await waitFor(
      () => readJsonl(logFile).find((e) => e.event === 'start' && e.account === 'A'),
      25_000,
      150,
      'claude initial start on A'
    )
    const hostProof = app.verifyTerminalHost()
    const convBefore = startA.conversationId
    const agentPid = startA.pid
    const paneKey = startA.paneKey || term.paneKey

    await app.sendTerminal(term, 'Turn 1 for claude\r')
    await waitFor(
      () => readJsonl(logFile).some((e) => e.event === 'prompt' && e.account === 'A'),
      20_000,
      150,
      'claude turn 1 on A'
    )
    await sleep(400)

    let heldToast = null
    let allToastsAfterSwitch = []
    let agentAliveAfterSwitch = null
    let editorAliveAfterSwitch = null
    let unsavedAbsentOnDiskBefore = null
    let diskStillUnsaved = null
    let unsavedTextDeliveredToPrompt = null
    let limit1ErrorAt = null
    let limit1AgentStatus = null
    let accountSelectedAfterLimit1At = null

    if (withEditor) {
      const unsavedToken = `UNSAVED_DRAFT_claude_auto_vim_${iter}`
      await app.sendTerminal(term, 'OPEN_EDITOR:vim\r')
      const edEv = await waitFor(
        () => readJsonl(logFile).find((e) => e.event === 'editor_opened'),
        20_000,
        150,
        'claude vim opened'
      )
      const editorPid = edEv.editorPid
      const promptFile = edEv.promptFile
      await sleep(600)

      await app.sendTerminal(term, `i${unsavedToken}\x1b`)
      await sleep(500)

      const diskBefore = fs.existsSync(promptFile) ? fs.readFileSync(promptFile, 'utf8') : ''
      unsavedAbsentOnDiskBefore = !diskBefore.includes(unsavedToken)

      // Produce Limit #1 via fire-limit while vim is open (sends UserPromptSubmit + StopFailure with error=rate_limit, error_details, last_assistant_message).
      fs.writeFileSync(path.join(runDir, 'fire-limit'), '1\n', 'utf8')
      const lim1Hook = await waitFor(
        () => readJsonl(logFile).find((e) => e.event === 'hook' && e.eventName === 'StopFailure'),
        15_000,
        100,
        'limit 1 StopFailure hook'
      )
      limit1ErrorAt = lim1Hook.t

      heldToast = await waitFor(
        async () => {
          const toasts = await app.readToasts()
          return toasts.find((t) => /wasn.?t moved|unsent text|editor|not moved/i.test(t)) || null
        },
        15_000,
        200,
        'claude held toast'
      ).catch(() => null)
      allToastsAfterSwitch = await app.readToasts().catch(() => [])
      limit1AgentStatus = await readPaneAgentStatus(app, repoDir, paneKey)

      const listAfterLim1 = await app.page.evaluate(() => window.api.claudeAccounts.list({ runtime: 'host' })).catch(() => null)
      if (listAfterLim1?.activeAccountId === 'claude-acct-b') {
        accountSelectedAfterLimit1At = Date.now()
      }

      agentAliveAfterSwitch = isPidAlive(agentPid)
      editorAliveAfterSwitch = isPidAlive(editorPid)
      const diskAfterSwitch = fs.existsSync(promptFile) ? fs.readFileSync(promptFile, 'utf8') : ''
      diskStillUnsaved = !diskAfterSwitch.includes(unsavedToken)

      // Save & close vim, verify unsaved text delivered as prompt on A.
      await app.sendTerminal(term, '\x1b:wq\r')
      const closedEv = await waitFor(
        () => readJsonl(logFile).find((e) => e.event === 'editor_closed'),
        15_000,
        150,
        'claude vim closed'
      )
      unsavedTextDeliveredToPrompt = String(closedEv.text || '').includes(unsavedToken)
      await waitFor(
        () =>
          readJsonl(logFile).some(
            (e) => e.event === 'prompt' && e.account === 'A' && String(e.text || '').includes(unsavedToken)
          ),
        15_000,
        150,
        'unsaved text prompt on A'
      )
      await sleep(500)
    }

    // Produce the moving limit (Limit #2 after editor close, or Limit #1 in no-editor control) via Follow up HIT_LIMIT.
    const priorStopFailures = readJsonl(logFile).filter((e) => e.event === 'hook' && e.eventName === 'StopFailure').length
    const sendLimitAt = Date.now()
    await app.sendTerminal(term, 'Follow up HIT_LIMIT\r')
    const limMoveHook = await waitFor(
      () => {
        const list = readJsonl(logFile).filter((e) => e.event === 'hook' && e.eventName === 'StopFailure')
        return list.length > priorStopFailures ? list[list.length - 1] : null
      },
      15_000,
      100,
      'moving StopFailure hook'
    )
    const limitErrorAt = limMoveHook.t

    // Poll for Account B selection, start on B, and reply/Stop on B (up to 30 s).
    let accountSelectedAt = accountSelectedAfterLimit1At
    let firstStartOnBAt = null
    let firstReplyOnBAt = null
    let startB = null
    let statusAfterMoveLimit = null

    const waitDeadline = Date.now() + 30_000
    while (Date.now() < waitDeadline) {
      if (accountSelectedAt === null) {
        const st = await app.page.evaluate(() => window.api.claudeAccounts.list({ runtime: 'host' })).catch(() => null)
        if (st?.activeAccountId === 'claude-acct-b') {
          accountSelectedAt = Date.now()
        }
      }
      const evs = readJsonl(logFile)
      if (!startB) {
        const b = evs.find((e) => e.event === 'start' && e.account === 'B')
        if (b) {
          startB = b
          firstStartOnBAt = b.t
        }
      }
      if (startB && firstReplyOnBAt === null) {
        const rep = evs.find(
          (e) =>
            e.account === 'B' &&
            e.t >= startB.t &&
            ((e.event === 'hook' && e.eventName === 'Stop') || e.event === 'prompt')
        )
        if (rep) {
          firstReplyOnBAt = rep.t
          break
        }
      }
      if (!startB && !statusAfterMoveLimit && Date.now() - limitErrorAt > 1200) {
        statusAfterMoveLimit = await readPaneAgentStatus(app, repoDir, paneKey)
      }
      await sleep(150)
    }

    if (!statusAfterMoveLimit) {
      statusAfterMoveLimit = await readPaneAgentStatus(app, repoDir, paneKey)
    }
    const finalClaudeList = await app.page.evaluate(() => window.api.claudeAccounts.list({ runtime: 'host' })).catch(() => null)
    const toastsAfterMove = await app.readToasts().catch(() => [])
    const convAfter = startB?.conversationId || null
    const sameConv = Boolean(convAfter && convAfter === convBefore)

    const delta = (ts) => (typeof ts === 'number' && typeof limitErrorAt === 'number' ? ts - limitErrorAt : null)
    const timings = {
      limit1ErrorAt,
      sendLimitAt,
      limitErrorAt,
      accountSelectedAt,
      firstStartOnBAt,
      firstReplyOnBAt,
      limitToSelectMs: delta(accountSelectedAt),
      limitToFirstStartOnBMs: delta(firstStartOnBAt),
      limitToFirstReplyOnBMs: delta(firstReplyOnBAt)
    }

    const pass = withEditor
      ? Boolean(
          agentAliveAfterSwitch &&
            editorAliveAfterSwitch &&
            heldToast &&
            unsavedAbsentOnDiskBefore &&
            diskStillUnsaved &&
            unsavedTextDeliveredToPrompt &&
            startB &&
            sameConv &&
            hostProof.ok !== false
        )
      : Boolean(startB && sameConv && hostProof.ok !== false)

    const res = {
      trialName,
      build: BUILD_LABEL,
      os: process.platform,
      withEditor,
      pass,
      howLimitProduced:
        'PTY input "Follow up HIT_LIMIT\\r" -> claude.exe sends UserPromptSubmit + StopFailure(error="rate_limit", error_details=msg, last_assistant_message=msg) via hooks.json + settings.json',
      orcaReceivedLimitStatus: statusAfterMoveLimit
        ? {
            state: statusAfterMoveLimit.state,
            prompt: statusAfterMoveLimit.prompt,
            lastAssistantMessage: statusAfterMoveLimit.lastAssistantMessage,
            mainAgent: statusAfterMoveLimit.mainAgent || null,
            providerSessionId: statusAfterMoveLimit.providerSession?.id || null
          }
        : null,
      limit1AgentStatus: limit1AgentStatus
        ? {
            state: limit1AgentStatus.state,
            prompt: limit1AgentStatus.prompt,
            lastAssistantMessage: limit1AgentStatus.lastAssistantMessage,
            mainAgent: limit1AgentStatus.mainAgent || null
          }
        : null,
      agentAliveAfterSwitch,
      editorAliveAfterSwitch,
      heldToast,
      allToastsAfterSwitch,
      unsavedAbsentOnDiskBefore,
      diskStillUnsaved,
      unsavedTextDeliveredToPrompt,
      movedOnB: Boolean(startB),
      convBefore,
      convAfter,
      sameConv,
      selectedAfter: finalClaudeList?.activeAccountId || null,
      toastsAfterMove,
      timings,
      hostProof
    }
    fs.writeFileSync(path.join(OUT_DIR, `followup-d-${trialName}.json`), JSON.stringify(res, null, 2), 'utf8')
    log(
      `[followup-d/${trialName}] pass=${pass} movedB=${Boolean(startB)} sameConv=${sameConv} tSel=${timings.limitToSelectMs}ms tStartB=${timings.limitToFirstStartOnBMs}ms tReplyB=${timings.limitToFirstReplyOnBMs}ms`
    )
    return res
  } finally {
    await app.stop()
    copyIfExists(path.join(runDir, 'claude-events.jsonl'), path.join(OUT_DIR, `followup-d-${trialName}-events.jsonl`))
    copyIfExists(path.join(runDir, 'electron-stderr.log'), path.join(OUT_DIR, `followup-d-${trialName}-app.log`))
  }
}

async function main() {
  const results = []
  for (const withEditor of [true, false]) {
    for (let iter = 1; iter <= 3; iter++) {
      const label = withEditor ? `claude-auto-vim-${iter}` : `claude-auto-no-editor-${iter}`
      try {
        results.push(await runClaudeAutoTrial({ withEditor, iter }))
      } catch (err) {
        log(`[followup-d/${label}] ERROR: ${err.stack || err}`)
        const failObj = {
          trialName: label,
          build: BUILD_LABEL,
          os: process.platform,
          withEditor,
          pass: false,
          error: String(err)
        }
        fs.writeFileSync(path.join(OUT_DIR, `followup-d-${label}.json`), JSON.stringify(failObj, null, 2), 'utf8')
        results.push(failObj)
      }
    }
  }

  const passed = results.filter((r) => r.pass).length
  const summary = {
    suite: 'case-d-win-claude-auto',
    build: BUILD_LABEL,
    os: process.platform,
    passed,
    total: results.length,
    results: results.map((r) => ({
      trialName: r.trialName,
      withEditor: r.withEditor,
      pass: r.pass,
      movedOnB: r.movedOnB ?? false,
      sameConv: r.sameConv ?? false,
      timings: r.timings || null,
      error: r.error || null
    }))
  }
  fs.writeFileSync(path.join(OUT_DIR, 'summary-case-d-win-claude-auto.json'), JSON.stringify(summary, null, 2), 'utf8')
  log(`Windows Case D Claude auto finished: ${passed}/${results.length}`)
  process.exit(passed === results.length ? 0 : 1)
}

void main()
