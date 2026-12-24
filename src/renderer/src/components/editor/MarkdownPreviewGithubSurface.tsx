import { useMemo, useState, type ComponentProps } from 'react'
import { MarkdownPreviewGithubHtmlContext } from './GithubPreviewMarkdown'
import { MarkdownPreviewGithubHtmlOffer } from './MarkdownPreviewGithubHtmlOffer'
import { detectLimitedMarkdownHtml } from './markdown-limited-html-detection'
import type { MarkdownPreviewHtmlMode } from './markdown-preview-github-plugins'
import { MarkdownPreviewSurface } from './markdown-preview/surface/MarkdownPreviewSurface'
import { useMarkdownPreviewTableColumnResize } from './use-markdown-preview-table-column-resize'

/** Upstream's preview surface plus draggable table columns and the GitHub HTML opt-in. */
export function MarkdownPreviewGithubSurface(
  props: ComponentProps<typeof MarkdownPreviewSurface>
): React.JSX.Element {
  const { documentState, filePath, foundation, largePreview } = props
  const { bodyRef, renderedContent } = foundation
  useMarkdownPreviewTableColumnResize(
    bodyRef,
    filePath,
    documentState.status === 'ready' ? documentState.content : renderedContent
  )

  const [htmlMode, setHtmlMode] = useState<MarkdownPreviewHtmlMode>('default')
  const [htmlModeFilePath, setHtmlModeFilePath] = useState(filePath)
  // Opening another file must not inherit the previous one's opt-in.
  if (htmlModeFilePath !== filePath) {
    setHtmlModeFilePath(filePath)
    setHtmlMode('default')
  }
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
