import { normalizeBrowserNavigationUrl } from '../../../../../shared/browser/navigation/browser-url'
import type { BrowserPage } from '../../../../../shared/browser/workspaces/browser-workspace-types'
import type { BrowserTabPageState } from '../describe-page/browser-page-types'
import { retryBrowserTabLoad as retryInGuest } from '../describe-page/browser-page-url-display'
import { offerBrowserUrlToEditor } from './load-browser-guest-url'

export function retryBrowserTabLoad(
  webview: Electron.WebviewTag | null,
  browserTab: BrowserPage,
  onUpdatePageState: (tabId: string, updates: BrowserTabPageState) => void
): void {
  const retryUrl =
    webview && normalizeBrowserNavigationUrl(browserTab.loadError?.validatedUrl ?? browserTab.url)
  const loadInGuest = (url: string): void =>
    retryInGuest(webview, { ...browserTab, url, loadError: null }, onUpdatePageState)
  if (
    retryUrl &&
    offerBrowserUrlToEditor(retryUrl, browserTab.worktreeId, browserTab.id, loadInGuest)
  ) {
    return
  }
  retryInGuest(webview, browserTab, onUpdatePageState)
}
