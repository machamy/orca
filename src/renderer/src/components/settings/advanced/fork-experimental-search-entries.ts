import { IS_FORK_DESKTOP_BUILD } from '../../../../../shared/internal-build'
import type { SettingsSearchEntry } from '../search/settings-search'
import { getAgentModelBadgeSearchEntry } from './agent-model-badge-search-entry'
import { getBrowserMarkdownHandoffSearchEntry } from './browser-markdown-handoff-search-entry'

/** The setting needs a team id in the app's signature, and the fork's own certificate has none. */
export const canKeepMacTerminalHostIdentity = !IS_FORK_DESKTOP_BUILD

/** No release carries that runtime under our version. */
export const canDownloadBunAotRuntime = !IS_FORK_DESKTOP_BUILD

export function getForkExperimentalSearchEntries(): Record<
  'browserMarkdownHandoff' | 'agentModelBadge',
  SettingsSearchEntry
> {
  return {
    browserMarkdownHandoff: getBrowserMarkdownHandoffSearchEntry(),
    agentModelBadge: getAgentModelBadgeSearchEntry()
  }
}
