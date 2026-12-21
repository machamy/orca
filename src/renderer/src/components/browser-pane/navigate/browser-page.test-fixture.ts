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
