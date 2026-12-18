import { loadBrowserGuestUrl } from '../../navigate/load-browser-guest-url'
import { startBrowserPageDeferredAttach } from './browser-page-deferred-attach'

type DeferredAttach = Parameters<typeof startBrowserPageDeferredAttach>[0]

/** Fork: a markdown or notebook address opens in the editor instead of attaching the guest to it. */
export function startInitialBrowserPageAttach(worktreeId: string, attach: DeferredAttach): void {
  loadBrowserGuestUrl({
    url: attach.initialUrl,
    worktreeId,
    browserPageId: attach.browserTabId,
    loadInGuest: (targetUrl) => {
      attach.lastKnownWebviewUrlRef.current = targetUrl
      startBrowserPageDeferredAttach({
        ...attach,
        initialUrl: targetUrl,
        requestedUrl: targetUrl === attach.initialUrl ? attach.requestedUrl : undefined
      })
    }
  })
}
