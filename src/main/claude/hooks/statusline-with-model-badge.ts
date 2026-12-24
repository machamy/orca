import type { HooksConfig } from '../../agent-hooks/installation/configuration/hook-config-schema'
import {
  getStatusLineScriptBaseName,
  removeManagedStatusLine as removeUpstreamStatusLine,
  type ClaudeCompatibleHookSettings
} from './hook-settings'
import {
  installClaudeManagedStatusLine as installUpstreamStatusLine,
  retireClaudeManagedStatusLine as retireUpstreamStatusLine
} from './statusline-install'
import {
  installModelBadgeStatusLineWrapper,
  restoreModelBadgeStatusLine
} from './statusline-model-badge-wrapper'

/** Wraps whatever the slot holds once upstream has put its own status line there. */
export function installClaudeManagedStatusLine(
  config: HooksConfig,
  settings: ClaudeCompatibleHookSettings
): HooksConfig {
  return installModelBadgeStatusLineWrapper(
    installUpstreamStatusLine(config, settings),
    getStatusLineScriptBaseName(settings)
  )
}

// Unwrapped first, so upstream still recognizes its own entry.
export function retireClaudeManagedStatusLine(
  config: HooksConfig,
  settings: ClaudeCompatibleHookSettings
): HooksConfig {
  const badge = restoreModelBadgeStatusLine(config, getStatusLineScriptBaseName(settings))
  return retireUpstreamStatusLine(badge.config, settings)
}

export function removeManagedStatusLine(
  config: HooksConfig,
  scriptFileName: string
): { config: HooksConfig; changed: boolean } {
  const badge = restoreModelBadgeStatusLine(config, scriptFileName.replace(/\.(?:cmd|sh)$/, ''))
  const removed = removeUpstreamStatusLine(badge.config, scriptFileName)
  return { config: removed.config, changed: badge.changed || removed.changed }
}
