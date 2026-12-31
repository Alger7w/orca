// The agent mail rule for a chat without a bot's opening, which has it: once per context, or with each
// agent mail where Orca can't tell that the agent still has it.
import type { AgentJournalMessageItem } from '#shared/agent-session/journal/agent-session-journal-types'
import { orchestrationMailNotice } from '#shared/agent-session/journal/agent-session-message-source'
import { BOT_ITEM_MAIL_SENDER } from '#shared/bots/items/bot-item-mail-sender'
import { AGENT_STATUS_RULE } from '#shared/orchestration/mailbox/agent-status-rule'
import { type OncePerContext, reportsCompactions } from './once-per-context'

export function agentMailRuleNote(
  once: OncePerContext,
  sessionId: string,
  message: AgentJournalMessageItem,
  { agent, context }: { agent: string | undefined; context: string }
): { text: string; given: () => void } | null {
  const mail = orchestrationMailNotice(message.from)?.messages ?? []
  const had = once.read(sessionId)
  return mail.every(({ from }) => from === BOT_ITEM_MAIL_SENDER) ||
    (reportsCompactions(agent) && had.key === context)
    ? null
    : { text: `[Orca: agent mail. ${AGENT_STATUS_RULE}]`, given: () => had.given(context) }
}
