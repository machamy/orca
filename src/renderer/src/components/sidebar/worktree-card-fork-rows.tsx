import React, { useCallback, useMemo } from 'react'
import { useShallow } from '@/store/shallow'
import { useAppStoreFields } from '@/store/use-app-store-keys'
import type { AppState } from '@/store/types'
import { isExecutionHostForWorktree } from '@/lib/workspace/ownership/qualified-worktree-execution-owner'
import type { DashboardAgentRow } from '@/lib/agent-status/presentation/dashboard-agent-row'
import { getPtyExecutionHost } from '../../../../shared/terminal/pty/lifecycle/terminal-execution-host'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { TerminalTab } from '../../../../shared/workspace-layout/terminal-tab-types'
import WorktreeCardAgents from './workspace-card/activity/WorktreeCardAgents'
import {
  useAgentPresentation,
  useWorktreeAgentRows
} from './workspace-card/activity/useWorktreeAgentRows'
import { WorktreeCardTerminalTabRows } from './worktree-card-terminal-tab-rows'
import { SummaryFocusAgents } from './WorktreeCardSummaryFocus'

const NO_TABS: TerminalTab[] = []
type CardTabState = Pick<
  AppState,
  'tabsByWorktree' | 'unifiedTabsByWorktree' | 'ptyIdsByTabId' | 'worktreesByRepo' | 'repos'
>

// Same-ID worktrees on two hosts share `tabsByWorktree[id]`; a tab of known host shows on its card only.
function terminalTabsOnCardHost(
  state: CardTabState,
  worktreeId: string,
  hostId: ExecutionHostId | undefined
): TerminalTab[] {
  const tabs = state.tabsByWorktree[worktreeId] ?? NO_TABS
  if (!hostId || tabs.length === 0) {
    return tabs
  }
  const unified = state.unifiedTabsByWorktree[worktreeId] ?? []
  return tabs.filter((tab) => {
    const paneHost =
      unified.find((item) => item.contentType === 'terminal' && item.entityId === tab.id)
        ?.executionHostId ?? getPtyExecutionHost(state.ptyIdsByTabId[tab.id]?.[0] ?? tab.ptyId)
    return !paneHost || isExecutionHostForWorktree(state, worktreeId, hostId, paneHost)
  })
}

function useWorktreeCardUncoveredTabs(
  worktreeId: string,
  agents: readonly DashboardAgentRow[],
  executionHostId?: ExecutionHostId
): TerminalTab[] {
  const terminalTabs = useAppStoreFields(
    ['tabsByWorktree', 'unifiedTabsByWorktree', 'ptyIdsByTabId', 'worktreesByRepo', 'repos'],
    useShallow((s) => terminalTabsOnCardHost(s, worktreeId, executionHostId))
  )
  return useMemo(() => {
    const covered = new Set(agents.map((agent) => agent.tab.id))
    // Plain unnamed shells stay hidden; agent tabs and tabs the user named get a row.
    return terminalTabs.filter(
      (tab) => !covered.has(tab.id) && (tab.launchAgent || tab.customTitle)
    )
  }, [agents, terminalTabs])
}

/** The agents the card's pill counts: without the ones another agent started. */
function useRootAgents(
  worktreeId: string,
  agents: readonly DashboardAgentRow[]
): readonly DashboardAgentRow[] {
  const roots = useAgentPresentation(
    `roots\0${worktreeId}`,
    useCallback((p) => p.display.roots(worktreeId), [worktreeId])
  )
  return useMemo(() => agents.filter((agent) => roots.includes(agent.paneKey)), [agents, roots])
}

/** Upstream's agent rows, then the terminal tabs no agent row covers. */
export default React.memo(function WorktreeCardAgentsWithTerminalTabs({
  className,
  ...card
}: React.ComponentProps<typeof WorktreeCardAgents>) {
  const agents = useWorktreeAgentRows(card.worktreeId, true, card.executionHostId)
  const uncoveredTabs = useWorktreeCardUncoveredTabs(card.worktreeId, agents, card.executionHostId)
  const rootAgents = useRootAgents(card.worktreeId, agents)
  const alone = uncoveredTabs.length === 0
  const agentRows = (
    <SummaryFocusAgents value={rootAgents}>
      <WorktreeCardAgents {...card} className={alone ? className : undefined} />
    </SummaryFocusAgents>
  )
  if (alone) {
    return agentRows
  }
  return (
    <div className={className}>
      {agentRows}
      <WorktreeCardTerminalTabRows
        worktreeId={card.worktreeId}
        executionHostId={card.executionHostId}
        tabs={uncoveredTabs}
      />
    </div>
  )
})
