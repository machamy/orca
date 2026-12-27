import { useAppStore } from '@/store'
import { findBrowserPage, loadBrowserGuestUrl } from '../../navigate/load-browser-guest-url'
import { startBrowserPageDeferredAttach as attachGuest } from '@/lib/browser/guest/browser-page-deferred-attach'

export {
  bindBrowserPageDeferredAttachHandlers,
  failedBrowserPageAttachments,
  resumeMountedBrowserPageAttach
} from '@/lib/browser/guest/browser-page-deferred-attach'

/** A markdown or notebook address opens in the editor instead of attaching the guest to it. */
export function startBrowserPageDeferredAttach(attach: Parameters<typeof attachGuest>[0]): void {
  const page = findBrowserPage(useAppStore.getState(), attach.browserTabId)
  if (!page) {
    attachGuest(attach)
    return
  }
  loadBrowserGuestUrl({
    url: attach.initialUrl,
    worktreeId: page.worktreeId,
    browserPageId: page.id,
    loadInGuest: (targetUrl) => {
      attach.lastKnownWebviewUrlRef.current = targetUrl
      attachGuest({
        ...attach,
        initialUrl: targetUrl,
        requestedUrl: targetUrl === attach.initialUrl ? attach.requestedUrl : undefined
      })
    }
  })
}
