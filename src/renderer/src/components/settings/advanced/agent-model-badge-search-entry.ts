import type { SettingsSearchEntry } from '../search/settings-search'
import { forkTranslate } from '@/i18n/fork-translate'
import { forkSearchKeyword } from '../search/fork-search-keyword'
import { translateSearchKeyword } from '../search/settings-search-keywords'

/** Fork: the pane-corner model/effort badge. Searchable because hiding it from
 *  its own menu leaves Settings as the only way back. */
export function getAgentModelBadgeSearchEntry(): SettingsSearchEntry {
  return {
    title: forkTranslate(
      'auto.components.settings.experimental.search.agentModelBadge.title',
      'Model badge'
    ),
    description: forkTranslate(
      'auto.components.settings.experimental.search.agentModelBadge.description',
      "Show the agent's current model and reasoning effort in a corner of its pane."
    ),
    keywords: [
      ...translateSearchKeyword(
        'auto.components.settings.experimental.search.0d24759f14',
        'experimental'
      ),
      ...forkSearchKeyword(
        'auto.components.settings.experimental.search.agentModelBadge.model',
        'model'
      ),
      ...forkSearchKeyword(
        'auto.components.settings.experimental.search.agentModelBadge.effort',
        'effort'
      ),
      ...forkSearchKeyword(
        'auto.components.settings.experimental.search.agentModelBadge.badge',
        'badge'
      ),
      ...forkSearchKeyword(
        'auto.components.settings.experimental.search.agentModelBadge.reasoning',
        'reasoning'
      ),
      ...forkSearchKeyword(
        'auto.components.settings.experimental.search.agentModelBadge.pane',
        'pane'
      )
    ]
  }
}
