import { detectLanguage } from '../../../../../shared/editor-language/editor-language-detect'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import { browserFileUrlToAbsolutePath } from './browser-artifact-upload'

// Chromium shows these file:// documents as raw source; the editor has a rendered view for each.
const EDITOR_RENDERED_LANGUAGES = new Set(['notebook', 'markdown'])

/** Governs markdown only: notebooks always open in the editor. */
export function isBrowserMarkdownEditorHandoffEnabled(
  settings: Pick<GlobalSettings, 'browserMarkdownEditorHandoff'> | null | undefined
): boolean {
  return settings?.browserMarkdownEditorHandoff !== false
}

export function getEditorRenderedPathFromBrowserUrl(
  url: string,
  options?: { markdownHandoff?: boolean }
): string | null {
  const filePath = browserFileUrlToAbsolutePath(url)
  if (!filePath) {
    return null
  }
  const language = detectLanguage(filePath)
  if (!EDITOR_RENDERED_LANGUAGES.has(language)) {
    return null
  }
  return language === 'markdown' && options?.markdownHandoff === false ? null : filePath
}
