import type { SettingsSearchEntry } from '../search/settings-search'
import { getAgentModelBadgeSearchEntry } from './agent-model-badge-search-entry'
import { getBrowserMarkdownHandoffSearchEntry } from './browser-markdown-handoff-search-entry'

export function getForkExperimentalSearchEntries(): Record<
  'browserMarkdownHandoff' | 'agentModelBadge',
  SettingsSearchEntry
> {
  return {
    browserMarkdownHandoff: getBrowserMarkdownHandoffSearchEntry(),
    agentModelBadge: getAgentModelBadgeSearchEntry()
  }
}
