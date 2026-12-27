// `!cmd` rows the person ran ride ahead of their next words, once, as automation results do.

import {
  AGENT_JOURNAL_THREAD_SCOPE,
  type AgentJournalMessageItem,
  type AgentJournalSubmission
} from '../../../shared/agent-session/journal/agent-session-journal-types'
import type { AgentJournalTurnScope } from '../../../shared/agent-session/journal/agent-session-journal-turn-scope'
import { refusedBeforeWrite } from '../../../shared/agent-session/lifecycle/stopping/agent-session-stopped-history'
import {
  nativeChatShellCommandAgentContext,
  nativeChatShellCommandBody,
  nativeChatShellCommandClientMessageId,
  nativeChatShellCommandOf,
  type NativeChatShellCommandRun
} from '../../../shared/native-chat/native-chat-shell-command'
import type { AgentSessionJournal } from '../agent-session-journal/store/journal-store'
import { sendCarriesRideAlong, withRideAlong } from './structured-agent-session-automation-results'
import {
  structuredAgentSessionRideAlong as upstreamRideAlong,
  type StructuredAgentSessionRideAlong
} from './structured-agent-session-ride-along'

type ShellCommandJournal = Pick<AgentSessionJournal, 'appendItem'> & {
  reads: Pick<AgentSessionJournal['reads'], 'visitItems' | 'contextFloor' | 'submission'>
}

async function runsSinceClear(
  reads: ShellCommandJournal['reads']
): Promise<NativeChatShellCommandRun[]> {
  const rows: { sequence: number; run: NativeChatShellCommandRun }[] = []
  await reads.visitItems({ kinds: ['status'] }, (_itemId, sequence, body) => {
    const run = nativeChatShellCommandOf(body)
    if (run) {
      rows.push({ sequence, run })
    }
  })
  if (rows.length === 0) {
    return []
  }
  const floor = (await reads.contextFloor())?.sequence ?? 0
  return rows
    .filter((row) => row.sequence > floor)
    .toSorted((a, b) => a.sequence - b.sequence)
    .map(({ run }) => run)
}

/** Unread runs, those a refused send claimed, and those this send claimed (a fresh retry re-carries them). */
async function carriedShellCommands(
  journal: ShellCommandJournal,
  turnScope: AgentJournalTurnScope,
  submission: AgentJournalSubmission,
  personal: boolean,
  body: AgentJournalMessageItem
): Promise<NativeChatShellCommandRun[]> {
  if (!sendCarriesRideAlong(turnScope, personal, body)) {
    return []
  }
  const runs = await runsSinceClear(journal.reads)
  const refused = new Set<string>()
  for (const carrierId of new Set(runs.flatMap((run) => (run.readWith ? [run.readWith] : [])))) {
    const carrier = await journal.reads.submission(carrierId)
    if (carrier && refusedBeforeWrite(carrier)) {
      refused.add(carrierId)
    }
  }
  return runs.filter(
    (run) =>
      run.readWith === undefined ||
      run.readWith === submission.clientMessageId ||
      refused.has(run.readWith)
  )
}

async function markShellCommandsRead(
  journal: ShellCommandJournal,
  runs: readonly NativeChatShellCommandRun[],
  clientMessageId: string,
  fence: number
): Promise<void> {
  for (const run of runs) {
    if (run.readWith === clientMessageId) {
      continue
    }
    await journal.appendItem(
      { provider: 'orca', clientMessageId: nativeChatShellCommandClientMessageId(run.runId) },
      nativeChatShellCommandBody({ ...run, readWith: clientMessageId }),
      { fence, turnScope: AGENT_JOURNAL_THREAD_SCOPE }
    )
  }
}

function shellCommandsRideAlong(runs: readonly NativeChatShellCommandRun[]): string[] {
  return runs.length === 0 ? [] : [nativeChatShellCommandAgentContext(runs.map((run) => run.text))]
}

/** Upstream's ride-along with the person's `!cmd` runs right ahead of their words. */
export function structuredAgentSessionRideAlong(
  ...args: Parameters<typeof upstreamRideAlong>
): StructuredAgentSessionRideAlong {
  const [ctx, submission, body] = args
  const upstream = upstreamRideAlong(...args)
  let runs: NativeChatShellCommandRun[] = []
  return {
    ...upstream,
    claim: async (fence, turnScope, personal = submission.source?.kind === 'user') => {
      await upstream.claim(fence, turnScope, personal)
      runs = await carriedShellCommands(ctx.journal, turnScope, submission, personal, body)
      await markShellCommandsRead(ctx.journal, runs, submission.clientMessageId, fence)
    },
    outgoing: (sent, handoff) =>
      upstream.outgoing(withRideAlong(sent, shellCommandsRideAlong(runs)), handoff)
  }
}
