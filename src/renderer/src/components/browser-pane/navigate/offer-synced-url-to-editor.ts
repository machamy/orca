import type { MutableRefObject, RefObject } from 'react'
import { ORCA_BROWSER_BLANK_URL } from '../../../../../shared/browser/browser-blank-page'
import type { BrowserPage } from '../../../../../shared/browser/workspaces/browser-workspace-types'
import { issueBrowserGuestNavigation } from '../host-guest/metadata/browser-guest-metadata-cache'
import { offerBrowserUrlToEditor } from './load-browser-guest-url'

type SyncedGuest = {
  webview: Electron.WebviewTag
  lastKnownWebviewUrlRef: MutableRefObject<string | null>
  keepAddressBarFocusRef: MutableRefObject<boolean>
  addressBarInputRef: RefObject<HTMLInputElement | null>
  focusWebviewNow: () => boolean
}

/** True when the editor may take the store's new URL; a declined one loads as the sync would. */
export function offerSyncedUrlToEditor(
  url: string,
  page: BrowserPage,
  guest: SyncedGuest
): boolean {
  if (!page.worktreeId) {
    return false
  }
  return offerBrowserUrlToEditor(url, page.worktreeId, page.id, (targetUrl) => {
    const { webview } = guest
    guest.lastKnownWebviewUrlRef.current = targetUrl
    issueBrowserGuestNavigation(webview, () => {
      webview.src = targetUrl
    })
    if (targetUrl !== ORCA_BROWSER_BLANK_URL) {
      guest.keepAddressBarFocusRef.current = false
      if (document.activeElement === guest.addressBarInputRef.current) {
        guest.focusWebviewNow()
      }
    }
  })
}
