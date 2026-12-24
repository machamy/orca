import { useEffect, useMemo, useState, type ComponentProps } from 'react'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { MarkdownPreviewGithubHtmlContext } from './GithubPreviewMarkdown'
import { MarkdownPreviewGithubHtmlOffer } from './MarkdownPreviewGithubHtmlOffer'
import { normalizeMarkdownDefaultViewMode } from '../../../../shared/editor/markdown/markdown-default-view-mode'
import { detectLimitedMarkdownHtml } from './markdown-limited-html-detection'
import type { MarkdownPreviewHtmlMode } from './markdown-preview-github-plugins'
import { MarkdownPreviewSurface } from './markdown-preview/surface/MarkdownPreviewSurface'
import { useMarkdownPreviewTableColumnResize } from './use-markdown-preview-table-column-resize'

const isBlank = (content: string): boolean => content.trim() === ''

/** Upstream's preview surface plus draggable table columns and the GitHub HTML opt-in. */
export function MarkdownPreviewGithubSurface(
  props: ComponentProps<typeof MarkdownPreviewSurface>
): React.JSX.Element {
  const { documentState, filePath, foundation, largePreview } = props
  const { bodyRef, renderedContent, sourceRoutingWorktreeId } = foundation
  useMarkdownPreviewTableColumnResize(
    bodyRef,
    filePath,
    documentState.status === 'ready' ? documentState.content : renderedContent
  )

  const [htmlMode, setHtmlMode] = useState<MarkdownPreviewHtmlMode>('default')
  const [opened, setOpened] = useState(() => ({ filePath, blank: isBlank(renderedContent) }))
  // Opening another file must not inherit the previous one's opt-in.
  if (opened.filePath !== filePath) {
    setOpened({ filePath, blank: isBlank(renderedContent) })
    setHtmlMode('default')
  }
  // A new file has nothing to read, and Preview takes no typing.
  useEffect(() => {
    if (!opened.blank) {
      return
    }
    const { markdownViewMode, openFiles, settings } = useAppStore.getState()
    if (normalizeMarkdownDefaultViewMode(settings?.markdownDefaultViewMode) !== 'preview') {
      return
    }
    const editTab = openFiles.find(
      (file) =>
        file.mode === 'edit' &&
        file.filePath === opened.filePath &&
        file.worktreeId === sourceRoutingWorktreeId
    )
    if (editTab && markdownViewMode[editTab.id] === undefined) {
      appStoreActions.setMarkdownViewMode(editTab.id, 'rich')
    }
  }, [opened, sourceRoutingWorktreeId])
  // The large-preview worker renders with the default schema, so it gets no offer.
  const limitedHtml = useMemo(
    () => (largePreview ? null : detectLimitedMarkdownHtml(renderedContent)),
    [largePreview, renderedContent]
  )
  const githubHtml = useMemo(
    () => ({
      htmlMode,
      offer: limitedHtml?.limited ? (
        <MarkdownPreviewGithubHtmlOffer
          tags={limitedHtml.tags}
          htmlMode={htmlMode}
          onChange={setHtmlMode}
        />
      ) : null
    }),
    [htmlMode, limitedHtml]
  )

  return (
    <MarkdownPreviewGithubHtmlContext value={githubHtml}>
      <MarkdownPreviewSurface {...props} />
    </MarkdownPreviewGithubHtmlContext>
  )
}
