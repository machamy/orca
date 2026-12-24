import {
  getEditorRenderedPathFromBrowserUrl,
  isBrowserMarkdownEditorHandoffEnabled
} from '@/components/browser-pane/describe-page/editor-rendered-browser-url'
import { openBrowserPathInEditor } from '@/components/browser-pane/navigate/load-browser-guest-url'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import type { WorkspaceFilePreviewPlan } from './file-preview'

type FilePreviewRequest = {
  worktreeId: string
  placementWorkspaceId?: string
  linkContext?: unknown
  /** Set on the second pass, after the editor declined the document. */
  skipEditorHandoff?: boolean
}

/**
 * The guest would only hand this document straight back to the editor, so a tab here would be left
 * parked on the blank page as a stray "New Tab". True when the editor may take it; `openInBrowser`
 * runs again when it declines.
 */
export function handFilePreviewToEditor<Request extends FilePreviewRequest>(
  plan: WorkspaceFilePreviewPlan,
  request: Request,
  settings: GlobalSettings | null | undefined,
  openInBrowser: (request: Request) => unknown
): boolean {
  const url =
    plan.status === 'browser-tab' && !request.linkContext && !request.skipEditorHandoff
      ? plan.url
      : null
  const path = url
    ? getEditorRenderedPathFromBrowserUrl(url, {
        markdownHandoff: isBrowserMarkdownEditorHandoffEnabled(settings)
      })
    : null
  if (!path) {
    return false
  }
  const openDeclined = (): void => {
    openInBrowser({ ...request, skipEditorHandoff: true })
  }
  void openBrowserPathInEditor(path, request.placementWorkspaceId ?? request.worktreeId).then(
    (handedOff) => {
      if (!handedOff) {
        openDeclined()
      }
    },
    openDeclined
  )
  return true
}
