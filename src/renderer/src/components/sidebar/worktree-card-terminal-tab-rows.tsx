import React, { useCallback } from 'react'
import { SquareTerminal } from 'lucide-react'
import { activateAndRevealWorktree } from '@/lib/workspace/activation/worktree-activation'
import { activateTabAndFocusPane } from '@/lib/workspace/tabs/activate-tab-and-focus-pane'
import { useForkTranslate } from '@/i18n/use-fork-translate'
import { useLiveTerminalTabTitle } from '@/store/keyed-subscriptions/use-keyed-store-hooks'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { TerminalTab } from '../../../../shared/workspace-layout/terminal-tab-types'

const TERMINAL_TAB_ROW_CAP = 4

function TerminalTabRow({
  tab,
  onOpen
}: {
  tab: TerminalTab
  onOpen: (tabId: string) => void
}): React.JSX.Element {
  const liveTitle = useLiveTerminalTabTitle(tab.id, tab.title)
  const title = tab.customTitle ?? liveTitle
  return (
    <button
      type="button"
      onClick={() => onOpen(tab.id)}
      className="flex w-full items-center gap-1.5 rounded px-2 py-0.5 text-left text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
      title={title}
    >
      <SquareTerminal className="size-3 shrink-0" />
      <span className="truncate">{title}</span>
    </button>
  )
}

/** Muted rows for terminal tabs without an agent row, so open windows stay
 *  discoverable from the sidebar; click activates the workspace + tab. */
export const WorktreeCardTerminalTabRows = React.memo(function WorktreeCardTerminalTabRows({
  worktreeId,
  executionHostId,
  tabs
}: {
  worktreeId: string
  executionHostId?: ExecutionHostId
  tabs: readonly TerminalTab[]
}) {
  const forkT = useForkTranslate()
  const handleOpenTab = useCallback(
    (tabId: string) => {
      activateAndRevealWorktree(worktreeId, executionHostId ? { executionHostId } : undefined)
      activateTabAndFocusPane(tabId, null)
    },
    [worktreeId, executionHostId]
  )
  if (tabs.length === 0) {
    return null
  }
  const visible = tabs.slice(0, TERMINAL_TAB_ROW_CAP)
  const overflow = tabs.length - visible.length
  return (
    <div>
      {visible.map((tab) => (
        <TerminalTabRow key={tab.id} tab={tab} onOpen={handleOpenTab} />
      ))}
      {overflow > 0 ? (
        <div className="px-2 py-0.5 text-xs text-muted-foreground/70">
          {forkT('auto.components.sidebar.WorktreeCardAgents.moreTerminals', '+{{count}} more', {
            count: overflow
          })}
        </div>
      ) : null}
    </div>
  )
})
