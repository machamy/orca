/** The view a newly opened Markdown file starts in; per-tab toggles still override it. */
export type MarkdownDefaultViewMode = 'source' | 'rich' | 'preview'

/** Preview, because the rich editor refuses whole classes of documents and shows them as source. */
export const DEFAULT_MARKDOWN_DEFAULT_VIEW_MODE: MarkdownDefaultViewMode = 'preview'

/** Profiles saved before the setting existed (or with a malformed value) open in the default view. */
export function normalizeMarkdownDefaultViewMode(value: unknown): MarkdownDefaultViewMode {
  return value === 'source' || value === 'rich' ? value : DEFAULT_MARKDOWN_DEFAULT_VIEW_MODE
}
