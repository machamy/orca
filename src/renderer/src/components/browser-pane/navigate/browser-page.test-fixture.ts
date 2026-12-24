import type { BrowserPage } from '../../../../../shared/browser/workspaces/browser-workspace-types'

export function browserPageFixture(
  overrides: Partial<BrowserPage> & Pick<BrowserPage, 'id' | 'url'>
): BrowserPage {
  return {
    workspaceId: 'workspace-1',
    worktreeId: 'wt-1',
    title: '',
    loading: false,
    faviconUrl: null,
    canGoBack: false,
    canGoForward: false,
    loadError: null,
    createdAt: 0,
    ...overrides
  }
}

/** The store fields that put one browser page in front of the reader. */
export function readerOnBrowserPage({
  worktreeId = 'wt-1',
  workspaceId = 'workspace-1',
  pageId = 'page-1'
} = {}) {
  return {
    activeWorktreeId: worktreeId,
    activeGroupIdByWorktree: { [worktreeId]: 'group-1' },
    groupsByWorktree: { [worktreeId]: [{ id: 'group-1', activeTabId: 'browser-tab' }] },
    unifiedTabsByWorktree: {
      [worktreeId]: [
        { id: 'browser-tab', contentType: 'browser', entityId: workspaceId },
        { id: 'terminal-tab', contentType: 'terminal', entityId: 'terminal-1' }
      ]
    },
    browserTabsByWorktree: { [worktreeId]: [{ id: workspaceId, activePageId: pageId }] }
  }
}
