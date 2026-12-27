import type { GlobalSettings } from '#shared/settings/global-settings-types'
import type { WorkspaceFilePreviewPlan } from './file-preview'

type FilePreviewRequest = {
  worktreeId: string
  placementWorkspaceId?: string
  linkContext?: unknown
  /** Set on the second pass, after the editor declined the document. */
  skipEditorHandoff?: boolean
}

export type FilePreviewEditorOffer = {
  url: string
  workspaceId: string
  settings: GlobalSettings | null | undefined
  onDeclined: () => void
}

let offerToEditor: ((offer: FilePreviewEditorOffer) => boolean) | null = null

/** The browser pane, a layer above, supplies the offer. */
export function registerFilePreviewEditorOffer(
  offer: (offer: FilePreviewEditorOffer) => boolean
): () => void {
  offerToEditor = offer
  return () => {
    offerToEditor = null
  }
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
  if (plan.status !== 'browser-tab' || request.linkContext || request.skipEditorHandoff) {
    return false
  }
  return (
    offerToEditor?.({
      url: plan.url,
      workspaceId: request.placementWorkspaceId ?? request.worktreeId,
      settings,
      onDeclined: () => {
        openInBrowser({ ...request, skipEditorHandoff: true })
      }
    }) ?? false
  )
}
