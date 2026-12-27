import type { AgentSessionRefusalReference } from '#shared/agent-session/failures/agent-session-wire-refusals'

/** A preparation refusal with no reason of its own keeps the host's sentence, such as why the selected
 *  Codex account can't run. */
export function hostSaysWhyPreparationFailed(
  refusal: Pick<AgentSessionRefusalReference, 'details'> | undefined
): boolean {
  const details = refusal?.details
  return (
    details !== undefined &&
    'reason' in details &&
    details.reason === 'launchPreparationFailed' &&
    !('wslOffline' in details && details.wslOffline)
  )
}
