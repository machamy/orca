import 'katex/dist/katex.min.css'
import '@/assets/markdown-preview.css'
// Overrides the sheet above, so it must load after it whichever preview module comes first.
import '@/assets/markdown-preview-github.css'
import { createContext, useContext, useMemo, type ReactNode } from 'react'
import ReactMarkdown, { type Options } from 'react-markdown'
import {
  githubRehypePlugins,
  githubRemarkPlugins,
  type MarkdownPreviewHtmlMode
} from './markdown-preview-github-plugins'

export type { Components } from 'react-markdown'

/** Null for a document that cannot opt in to GitHub's wider HTML, such as a notebook cell. */
export const MarkdownPreviewGithubHtmlContext = createContext<{
  htmlMode: MarkdownPreviewHtmlMode
  /** Drawn above the document, inside its body. */
  offer: ReactNode
} | null>(null)

/** Stands in for react-markdown in the preview body and applies the GitHub reading rules. */
export default function GithubPreviewMarkdown({
  remarkPlugins,
  rehypePlugins,
  ...options
}: Options): React.JSX.Element {
  const githubHtml = useContext(MarkdownPreviewGithubHtmlContext)
  const htmlMode = githubHtml?.htmlMode ?? 'default'
  const githubRemark = useMemo(() => githubRemarkPlugins(remarkPlugins), [remarkPlugins])
  // One list per incoming list: the body swaps lists to repaint once the highlighter is ready.
  const githubRehype = useMemo(
    () => githubRehypePlugins(rehypePlugins, htmlMode),
    [htmlMode, rehypePlugins]
  )
  return (
    <>
      {githubHtml?.offer}
      <ReactMarkdown {...options} remarkPlugins={githubRemark} rehypePlugins={githubRehype} />
    </>
  )
}
