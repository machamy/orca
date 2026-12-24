import { createContext, useContext } from 'react'
import type { DashboardAgentRow } from '@/components/dashboard/rows/dashboard-agent-row'
import { useLiveTerminalTabTitle } from '@/store/keyed-subscriptions/use-keyed-store-hooks'
import { selectSummaryFocusAgent } from './worktree-card-summary-focus-agent'

/** The card's root agents, for the pill that upstream feeds with counts only. */
export const SummaryFocusAgents = createContext<readonly DashboardAgentRow[]>([])

/** Names the agent the collapsed pill is about; the variants fold upstream's counts into one. */
export function WorktreeCardSummaryFocus({
  agents: pillAgents,
  expanded
}: {
  agents: readonly DashboardAgentRow[]
  expanded: boolean
}): React.JSX.Element | null {
  const cardAgents = useContext(SummaryFocusAgents)
  const agents = pillAgents.length > 0 ? pillAgents : cardAgents
  const focus = expanded ? null : selectSummaryFocusAgent(agents)
  const liveTitle = useLiveTerminalTabTitle(focus?.tab.id, focus?.tab.title ?? '')
  const label = (focus?.tab.customTitle ?? liveTitle).trim()
  if (!label) {
    return null
  }
  const others = agents.length - 1
  return (
    <span className="contents [&~span]:flex-initial [&~span_.tabular-nums]:hidden [&~.tabular-nums]:hidden [&~svg]:order-2">
      <span
        className="order-1 min-w-0 flex-1 truncate text-[11px] text-muted-foreground"
        title={label}
      >
        {label}
      </span>
      {others > 0 && (
        <span className="order-1 shrink-0 text-[10px] tabular-nums text-muted-foreground/70">
          +{others}
        </span>
      )}
    </span>
  )
}
