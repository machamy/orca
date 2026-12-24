import type { AgentProviderSessionMetadata } from '../../../shared/agent-session/lifecycle/agent-session-resume'

/** Resume claims in flight: taken synchronously before the spawn, so only one pane resumes a session. */
const inFlightResumeClaims = new Map<string, number>()

/** Generous bound on one resume spawn; a leaked claim must not block forever. */
const RESUME_CLAIM_TTL_MS = 120_000

/** Includes the transcript path only for the agents whose session equality does. */
function resumeClaimKey(
  agent: string,
  providerSession: AgentProviderSessionMetadata | undefined
): string {
  const base = `${agent}\0${providerSession?.key ?? ''}\0${providerSession?.id ?? ''}`
  return agent === 'pi' || agent === 'prime-agent'
    ? `${base}\0${providerSession?.transcriptPath ?? ''}`
    : base
}

export function tryClaimAgentSessionResume(
  agent: string,
  providerSession: AgentProviderSessionMetadata | undefined,
  now: number = Date.now()
): boolean {
  const key = resumeClaimKey(agent, providerSession)
  const heldSince = inFlightResumeClaims.get(key)
  if (heldSince !== undefined && now - heldSince < RESUME_CLAIM_TTL_MS) {
    return false
  }
  inFlightResumeClaims.set(key, now)
  return true
}

export function releaseAgentSessionResume(
  agent: string,
  providerSession: AgentProviderSessionMetadata | undefined
): void {
  inFlightResumeClaims.delete(resumeClaimKey(agent, providerSession))
}
