import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { matchesSettingsSearch } from '../search/settings-search'
import { AgentModelBadgeExperimentalSetting } from './AgentModelBadgeExperimentalSetting'
import { BrowserMarkdownHandoffExperimentalSetting } from './BrowserMarkdownHandoffExperimentalSetting'
import { getExperimentalSearchEntry } from './experimental-search'

/** The Experimental rows only the fork has. */
export function ForkExperimentalRows(props: {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
}): React.JSX.Element {
  const searchQuery = useAppStoreKey('settingsSearchQuery')
  const entries = getExperimentalSearchEntry()
  return (
    <>
      {matchesSettingsSearch(searchQuery, [entries.browserMarkdownHandoff]) && (
        <BrowserMarkdownHandoffExperimentalSetting {...props} />
      )}
      {matchesSettingsSearch(searchQuery, [entries.agentModelBadge]) && (
        <AgentModelBadgeExperimentalSetting {...props} />
      )}
    </>
  )
}
