import type { FilePreviewEditorOffer } from '@/lib/browser/documents/file-preview-editor-handoff'
import {
  getEditorRenderedPathFromBrowserUrl,
  isBrowserMarkdownEditorHandoffEnabled
} from '../describe-page/editor-rendered-browser-url'

/** True when the editor may take the document; `onDeclined` runs if it then doesn't. */
export function offerFilePreviewToEditor({
  url,
  workspaceId,
  settings,
  onDeclined
}: FilePreviewEditorOffer): boolean {
  const path = getEditorRenderedPathFromBrowserUrl(url, {
    markdownHandoff: isBrowserMarkdownEditorHandoffEnabled(settings)
  })
  if (!path) {
    return false
  }
  // Loaded on use: the app shell registers this at startup, and the opener is heavy.
  void import('./load-browser-guest-url')
    .then(({ openBrowserPathInEditor }) => openBrowserPathInEditor(path, workspaceId))
    .then((handedOff) => {
      if (!handedOff) {
        onDeclined()
      }
    }, onDeclined)
  return true
}
