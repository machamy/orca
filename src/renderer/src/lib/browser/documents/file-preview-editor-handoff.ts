import {
  getEditorRenderedPathFromBrowserUrl,
  isBrowserMarkdownEditorHandoffEnabled
} from '@/components/browser-pane/describe-page/browser-page-url-display'
import { openBrowserPathInEditor } from '@/components/browser-pane/navigate/load-browser-guest-url'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import type { WorkspaceFilePreviewPlan } from './file-preview'

/**
 * Fork: the guest would only hand this document straight back to the editor, so a tab here would be
 * left parked on the blank page as a stray "New Tab". True when the editor takes it; `openInBrowser`
 * runs when it cannot.
 */
export function handFilePreviewToEditor(
  plan: WorkspaceFilePreviewPlan,
  params: {
    worktreeId: string
    placementWorkspaceId?: string
    linkContext?: unknown
    skipEditorHandoff?: boolean
  },
  settings: GlobalSettings | null | undefined,
  openInBrowser: () => void
): boolean {
  const url =
    plan.status === 'browser-tab' && !params.linkContext && !params.skipEditorHandoff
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
  void openBrowserPathInEditor(path, params.placementWorkspaceId ?? params.worktreeId).then(
    (handedOff) => {
      if (!handedOff) {
        openInBrowser()
      }
    },
    openInBrowser
  )
  return true
}
