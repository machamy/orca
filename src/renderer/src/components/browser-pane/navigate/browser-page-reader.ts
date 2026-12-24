import { useAppStore } from '@/store'
import { selectActiveTabForWorktree } from '@/store/slices/tabs/active-tab-selection'
import { subscribeAppStoreKeys } from '@/store/use-app-store-keys'
import type { BrowserPage } from '../../../../../shared/browser/workspaces/browser-workspace-types'
import { isFloatingWorkspaceId } from '../../../../../shared/workspace/identity/floating-workspace-worktree'

/** The floating panel shows its own tabs whichever workspace is active. */
export function isWorkspaceShown(worktreeId: string): boolean {
  return isFloatingWorkspaceId(worktreeId) || useAppStore.getState().activeWorktreeId === worktreeId
}

/** False for an agent's page that loads behind, or beside, the tab the person is typing in. */
export function readerIsOnBrowserPage(worktreeId: string, page: BrowserPage): boolean {
  const store = useAppStore.getState()
  const tab = selectActiveTabForWorktree(store, worktreeId)
  const browserTab = store.browserTabsByWorktree[worktreeId]?.find(
    ({ id }) => id === page.workspaceId
  )
  return (
    isWorkspaceShown(worktreeId) &&
    tab?.contentType === 'browser' &&
    tab.entityId === page.workspaceId &&
    browserTab?.activePageId === page.id
  )
}

/** Tells of every change that can bring the reader to a page, or change or close the page. */
export function watchBrowserPageReader(onChange: () => void): () => void {
  return subscribeAppStoreKeys(
    [
      'activeWorktreeId',
      'activeGroupIdByWorktree',
      'groupsByWorktree',
      'unifiedTabsByWorktree',
      'browserTabsByWorktree',
      'browserPagesByWorkspace'
    ],
    onChange
  )
}
