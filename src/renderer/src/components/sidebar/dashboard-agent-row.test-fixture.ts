import type { DashboardAgentRow } from '@/lib/agent-status/presentation/dashboard-agent-row'
import type { AgentRowState } from '../../../../shared/agent-status/presentation/agent-row-decay-state'

export function dashboardAgentRowFixture(args: {
  state: AgentRowState
  tabTitle: string
  customTitle?: string | null
  updatedAt?: number
  interrupted?: boolean
}): DashboardAgentRow {
  const { state, tabTitle, customTitle = null, updatedAt = 0 } = args
  const paneKey = `${tabTitle}:leaf`
  return {
    paneKey,
    agentType: 'claude',
    state,
    startedAt: updatedAt,
    tab: {
      id: tabTitle,
      ptyId: null,
      worktreeId: 'wt-1',
      title: tabTitle,
      customTitle,
      color: null,
      sortOrder: 0,
      createdAt: 0
    },
    entry: {
      paneKey,
      state: 'done',
      prompt: '',
      updatedAt,
      stateStartedAt: updatedAt,
      stateHistory: [],
      ...(args.interrupted === true ? { interrupted: true } : {})
    }
  }
}
