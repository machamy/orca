import {
  createMarkdownCodeSpanScanner,
  skipMarkdownBacktickRun
} from '../../../../../../shared/markdown/markdown-code-span-scanner'
import {
  forEachMarkdownLine,
  getMarkdownFenceRanges as getFencedRanges,
  isInsideMarkdownFenceRange,
  type MarkdownFenceRanges
} from '../../../../../../shared/markdown/markdown-fence-scanner'
import { createMarkdownIndentedCodeCursor } from '../../../../../../shared/markdown/markdown-indented-code-cursor'

export { isInsideMarkdownFenceRange, type MarkdownFenceRanges }

/** Fork: also covers indented code and inline spans, so an HTML tag inside any code stays text. */
export function getMarkdownFenceRanges(content: string): MarkdownFenceRanges {
  const fences = getFencedRanges(content)
  const isIndentedCode = createMarkdownIndentedCodeCursor(content, fences)
  const blocks = [...fences]
  forEachMarkdownLine(content, (lineStart, lineEnd) => {
    if (isIndentedCode(lineStart)) {
      blocks.push([lineStart, lineEnd])
    }
  })

  const spans: [number, number][] = []
  const scanner = createMarkdownCodeSpanScanner(content)
  let tick = content.indexOf('`')
  while (tick !== -1) {
    const end = isInsideMarkdownFenceRange(tick, blocks) ? null : scanner.findSpanEnd(tick)
    if (end !== null) {
      spans.push([tick, end])
    }
    tick = content.indexOf('`', end ?? skipMarkdownBacktickRun(content, tick))
  }
  return [...blocks, ...spans]
}

/** Fork: turns a toggle body's paragraph and break tags into Markdown, leaving those inside code alone. */
export function paragraphTagsToMarkdown(body: string): string {
  const code = getMarkdownFenceRanges(body)
  return body.replace(/<p\b[^>]*>|<\/p>|<br\s*\/?>/gi, (tag, offset: number) => {
    if (isInsideMarkdownFenceRange(offset, code)) {
      return tag
    }
    return /^<br/i.test(tag) ? '\n' : tag.startsWith('</') ? '\n\n' : ''
  })
}
