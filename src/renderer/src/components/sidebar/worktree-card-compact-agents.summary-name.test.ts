import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { DashboardAgentRow as DashboardAgentRowData } from '@/lib/agent-status/presentation/dashboard-agent-row'
import { TooltipProvider } from '@/components/ui/tooltip'
import { CompactAgentSummaryButton } from './workspace-card/activity/worktree-card-compact-agents'
import { SummaryFocusAgents } from './WorktreeCardSummaryFocus'
import { dashboardAgentRowFixture } from './dashboard-agent-row.test-fixture'
import type { AgentRowState } from '../../../../shared/agent-status/presentation/agent-row-decay-state'

function makeAgent(state: AgentRowState, tabTitle: string, updatedAt = 0): DashboardAgentRowData {
  return dashboardAgentRowFixture({ state, tabTitle, updatedAt })
}

// The state dots inside the pill hang a tooltip off a context provider App supplies.
function renderPill(props: { agents: DashboardAgentRowData[]; expanded: boolean }): string {
  return renderToStaticMarkup(
    React.createElement(
      TooltipProvider,
      null,
      React.createElement(CompactAgentSummaryButton, {
        agents: props.agents,
        subjectLabel: 'agents',
        expanded: props.expanded,
        onToggle: () => {}
      })
    )
  )
}

function renderCollapsed(agents: DashboardAgentRowData[]): string {
  return renderPill({ agents, expanded: false })
}

describe('collapsed agent summary', () => {
  it('names the working tab instead of only counting agents', () => {
    // The pill used to render state dots, provider icons and `+N` only, so the
    // card could say three agents are busy without saying which terminal.
    const markup = renderCollapsed([
      makeAgent('done', 'T2-셸'),
      makeAgent('working', 'T1-클로드', 20),
      makeAgent('idle', 'T3-분할')
    ])

    expect(markup).toContain('T1-클로드')
    // Exactly one count, and it counts the other AGENTS — not hidden icons.
    expect(markup.match(/\+\d/g)).toEqual(['+2'])
    expect(markup).not.toContain('T2-셸')
  })

  it('still names the agent on a card that was read, where the pill gets counts only', () => {
    const pill = React.createElement(CompactAgentSummaryButton, {
      groups: [{ state: 'working', count: 2, icons: [], identities: [] }],
      subjectLabel: 'agents',
      expanded: false,
      onToggle: () => {}
    })
    const markup = renderToStaticMarkup(
      React.createElement(
        TooltipProvider,
        null,
        React.createElement(
          SummaryFocusAgents,
          { value: [makeAgent('working', 'T1-클로드'), makeAgent('idle', 'T2-셸')] },
          pill
        )
      )
    )

    expect(markup).toContain('T1-클로드')
    expect(markup).toContain('+1')
  })

  it('says nothing extra when a single agent is already named', () => {
    const markup = renderCollapsed([makeAgent('working', 'solo', 5)])

    expect(markup).toContain('solo')
    expect(markup).not.toContain('+1')
  })

  it('keeps the name out of the expanded header, which already has one', () => {
    const markup = renderPill({ agents: [makeAgent('working', 'T1-클로드', 5)], expanded: true })

    expect(markup).toContain('agents')
    expect(markup).not.toContain('T1-클로드')
  })
})
