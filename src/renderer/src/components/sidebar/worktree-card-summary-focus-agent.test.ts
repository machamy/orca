import { describe, expect, it } from 'vitest'
import type { DashboardAgentRow as DashboardAgentRowData } from '@/components/dashboard/rows/dashboard-agent-row'
import {
  selectSummaryFocusAgent,
  summaryFocusAgentLabel
} from './worktree-card-summary-focus-agent'
import { dashboardAgentRowFixture } from './dashboard-agent-row.test-fixture'
import type { AgentRowState } from '../../../../shared/agent-status/presentation/agent-row-decay-state'

function makeAgent(
  overrides: {
    state?: AgentRowState
    tabTitle?: string
    customTitle?: string | null
    updatedAt?: number
    interrupted?: boolean
  } = {}
): DashboardAgentRowData {
  const { state = 'idle', tabTitle = 'tab', ...rest } = overrides
  return dashboardAgentRowFixture({ state, tabTitle, ...rest })
}

describe('selectSummaryFocusAgent', () => {
  it('names a working agent over one that is merely done', () => {
    const working = makeAgent({ state: 'working', tabTitle: 'T1-클로드' })
    const agents = [makeAgent({ state: 'done', tabTitle: 'T2-셸' }), working]

    expect(selectSummaryFocusAgent(agents)).toBe(working)
  })

  it('prefers an agent waiting on the user over an idle one', () => {
    const waiting = makeAgent({ state: 'waiting', tabTitle: 'needs-input' })
    const agents = [makeAgent({ state: 'idle', tabTitle: 'quiet' }), waiting]

    expect(selectSummaryFocusAgent(agents)).toBe(waiting)
  })

  it('breaks a same-state tie with the most recent activity', () => {
    const older = makeAgent({ state: 'working', tabTitle: 'older', updatedAt: 10 })
    const newer = makeAgent({ state: 'working', tabTitle: 'newer', updatedAt: 20 })

    expect(selectSummaryFocusAgent([older, newer])).toBe(newer)
    expect(selectSummaryFocusAgent([newer, older])).toBe(newer)
  })

  it('has nothing to name when there are no agents', () => {
    expect(selectSummaryFocusAgent([])).toBeNull()
  })
})

describe('summaryFocusAgentLabel', () => {
  it('uses the name the tab bar shows, preferring a user-set title', () => {
    expect(summaryFocusAgentLabel(makeAgent({ tabTitle: 'auto', customTitle: '내 탭' }))).toBe(
      '내 탭'
    )
    expect(summaryFocusAgentLabel(makeAgent({ tabTitle: 'auto' }))).toBe('auto')
  })
})
