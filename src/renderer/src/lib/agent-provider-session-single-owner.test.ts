import { describe, expect, it } from 'vitest'
import {
  releaseAgentSessionResume,
  tryClaimAgentSessionResume
} from './agent-provider-session-single-owner'

const SESSION_C1 = { key: 'session_id' as const, id: 'C1' }
const SESSION_C2 = { key: 'session_id' as const, id: 'C2' }

describe('resume claims', () => {
  it('lets exactly one pane resume a session inside one burst', () => {
    releaseAgentSessionResume('claude', SESSION_C1)

    expect(tryClaimAgentSessionResume('claude', SESSION_C1, 1_000)).toBe(true)
    expect(tryClaimAgentSessionResume('claude', SESSION_C1, 1_500)).toBe(false)

    releaseAgentSessionResume('claude', SESSION_C1)
    expect(tryClaimAgentSessionResume('claude', SESSION_C1, 2_000)).toBe(true)
    releaseAgentSessionResume('claude', SESSION_C1)
  })

  it('lets a leaked claim expire instead of blocking the session forever', () => {
    releaseAgentSessionResume('claude', SESSION_C2)

    expect(tryClaimAgentSessionResume('claude', SESSION_C2, 0)).toBe(true)
    expect(tryClaimAgentSessionResume('claude', SESSION_C2, 120_001)).toBe(true)
    releaseAgentSessionResume('claude', SESSION_C2)
  })
})
