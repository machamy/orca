import { invalidateBrowserGuestUrlProbe } from '../../navigate/load-browser-guest-url'
import {
  createBrowserPageWebviewNavigationHandlers as createUpstreamHandlers,
  isPageDocumentNavigationStart,
  type BrowserPageWebviewNavigationHandlers,
  type BrowserPageWebviewNavigationHandlersArgs
} from './browser-page-webview-navigation-handlers'

/** Upstream's handlers; a pending editor handoff is stale once the guest navigates by itself. */
export function createBrowserPageWebviewNavigationHandlers(
  args: BrowserPageWebviewNavigationHandlersArgs
): BrowserPageWebviewNavigationHandlers {
  const handlers = createUpstreamHandlers(args)
  return {
    ...handlers,
    handleDidStartNavigation: (event) => {
      if (isPageDocumentNavigationStart(event) && event.url) {
        invalidateBrowserGuestUrlProbe(args.browserTabId)
      }
      handlers.handleDidStartNavigation(event)
    },
    // A navigation can commit without a matching start event.
    handleFullDidNavigate: (event) => {
      if (event.isMainFrame !== false) {
        invalidateBrowserGuestUrlProbe(args.browserTabId)
      }
      handlers.handleFullDidNavigate(event)
    },
    // A pushState reaches neither handler above.
    handleDidNavigateInPage: (event) => {
      if (event.isMainFrame !== false) {
        invalidateBrowserGuestUrlProbe(args.browserTabId)
      }
      handlers.handleDidNavigateInPage(event)
    }
  }
}
