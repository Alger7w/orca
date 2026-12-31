// What a chat is told once per context (its Needs you list, the agent mail rule): the key of what the
// agent has now, per session and in memory.
import { BoundedMap } from '#shared/collections/bounded-map'

/** Only these tell Orca of every compaction; another agent may have lost the text without a word. */
const REPORTS_COMPACTIONS: ReadonlySet<string> = new Set(['claude', 'codex'])

export const reportsCompactions = (agent: string | undefined): boolean =>
  agent !== undefined && REPORTS_COMPACTIONS.has(agent)

export type OncePerContext = ReturnType<typeof createOncePerContext>

export function createOncePerContext() {
  const had = new BoundedMap<string, { key: string | null }>({ maxEntries: 2_000 })
  /** The agent may not have it (any more). A new entry, so a send already on its way sees it too. */
  const forget = (sessionId: string): void => void had.set(sessionId, { key: null })
  return {
    forget,
    /** For a turn being planned: the key the agent has, and what to call once it took the turn. */
    read: (sessionId: string) => {
      const planned = had.get(sessionId)
      return {
        key: planned?.key ?? null,
        given: (key: string): void => {
          // Another send or a compaction since: whether the agent has this is unknown.
          if (had.get(sessionId) === planned) {
            had.set(sessionId, { key })
          } else {
            forget(sessionId)
          }
        }
      }
    }
  }
}
