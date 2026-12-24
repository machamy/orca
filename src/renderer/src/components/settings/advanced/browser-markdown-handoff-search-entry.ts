import type { SettingsSearchEntry } from '../search/settings-search'
import { forkTranslate } from '@/i18n/fork-translate'
import { forkSearchKeyword } from '../search/fork-search-keyword'
import { translateSearchKeyword } from '../search/settings-search-keywords'

export function getBrowserMarkdownHandoffSearchEntry(): SettingsSearchEntry {
  return {
    title: forkTranslate(
      'auto.components.settings.experimental.search.browserMarkdownHandoff.title',
      'Browser markdown handoff'
    ),
    description: forkTranslate(
      'auto.components.settings.experimental.search.browserMarkdownHandoff.description',
      'Open markdown file URLs from the embedded browser in the editor instead of as raw source.'
    ),
    keywords: [
      ...translateSearchKeyword(
        'auto.components.settings.experimental.search.0d24759f14',
        'experimental'
      ),
      ...forkSearchKeyword(
        'auto.components.settings.experimental.search.browserMarkdownHandoff.markdown',
        'markdown'
      ),
      ...forkSearchKeyword(
        'auto.components.settings.experimental.search.browserMarkdownHandoff.mdx',
        'mdx'
      ),
      ...forkSearchKeyword(
        'auto.components.settings.experimental.search.browserMarkdownHandoff.browser',
        'browser'
      ),
      ...forkSearchKeyword(
        'auto.components.settings.experimental.search.browserMarkdownHandoff.handoff',
        'handoff'
      ),
      ...forkSearchKeyword(
        'auto.components.settings.experimental.search.browserMarkdownHandoff.editor',
        'editor'
      ),
      ...forkSearchKeyword(
        'auto.components.settings.experimental.search.browserMarkdownHandoff.preview',
        'preview'
      ),
      ...forkSearchKeyword(
        'auto.components.settings.experimental.search.browserMarkdownHandoff.raw',
        'raw'
      )
    ]
  }
}
