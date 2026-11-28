import {
  getEditorRenderedPathFromBrowserUrl,
  isBrowserMarkdownEditorHandoffEnabled
} from '@/components/browser-pane/describe-page/browser-page-url-display'
import { openBrowserPathInEditor } from '@/components/browser-pane/navigate/load-browser-guest-url'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'

/**
 * Fork: the guest would only hand this document straight back to the editor, so a tab here would be
 * left parked on the blank page as a stray "New Tab". True when the editor takes it; `openInBrowser`
 * runs when it cannot.
 */
export function handFilePreviewToEditor(args: {
  url: string | null
  worktreeId: string
  settings: GlobalSettings | null | undefined
  openInBrowser: () => void
}): boolean {
  const path = args.url
    ? getEditorRenderedPathFromBrowserUrl(args.url, {
        markdownHandoff: isBrowserMarkdownEditorHandoffEnabled(args.settings)
      })
    : null
  if (!path) {
    return false
  }
  void openBrowserPathInEditor(path, args.worktreeId).then((handedOff) => {
    if (!handedOff) {
      args.openInBrowser()
    }
  }, args.openInBrowser)
  return true
}
