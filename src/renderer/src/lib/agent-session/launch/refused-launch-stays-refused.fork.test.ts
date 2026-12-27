import { expect, it, vi } from 'vitest'
import { markStructuredAgentSessionLaunchPublished } from './structured-agent-session-launch-publication'
import type { StructuredLaunchFailure } from './structured-agent-session-launch-failure'
import {
  getStructuredLaunchStateBySessionId,
  setStructuredLaunchState,
  type StructuredLaunchState
} from './structured-agent-session-launch-state-store'

const refusal: StructuredLaunchFailure = {
  kind: 'refused',
  code: 'agent_session_operation_invalid',
  details: { reason: 'launchPreparationFailed' },
  causeText: "The selected Codex account's folder is missing."
}

/** A new chat's launch that failed before the host's next tab list arrives. */
function failedLaunch(sessionId: string, failure?: StructuredLaunchFailure): void {
  const state = {
    intent: {
      sessionId,
      worktreeId: 'w',
      executionHostId: 'local',
      target: { kind: 'local' },
      params: { envelope: {} }
    },
    callers: { outcome: 'failed', onSettled: vi.fn(), entries: new Set() },
    ...(failure ? { failure } : {})
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: publication and its saved record read only these fields.
  setStructuredLaunchState(state as unknown as StructuredLaunchState)
}

it('keeps a refused Codex chat failed when a later tab list still shows its tab', () => {
  failedLaunch('refused', refusal)
  expect(markStructuredAgentSessionLaunchPublished('w', 'refused', 'local')).toBe(false)
  expect(getStructuredLaunchStateBySessionId('refused')?.callers.outcome).toBe('failed')

  failedLaunch('other')
  expect(markStructuredAgentSessionLaunchPublished('w', 'other', 'local')).toBe(true)
})
