import type { HooksConfig } from '../../agent-hooks/installation/configuration/hook-config-schema'
import {
  getStatusLineScriptFileName,
  removeManagedStatusLine,
  type ClaudeCompatibleHookSettings
} from './hook-settings'
import {
  installModelBadgeStatusLineWrapper,
  restoreModelBadgeStatusLine
} from './statusline-model-badge-wrapper'

/** Fork: wraps whatever the slot holds after upstream installed its managed status line. */
export function wrapStatusLineWithModelBadge(
  config: HooksConfig,
  settings: ClaudeCompatibleHookSettings
): HooksConfig {
  return installModelBadgeStatusLineWrapper(config, settings)
}

// Unwrap before upstream retires, so it still recognizes its own entry.
export function unwrapModelBadgeStatusLine(
  config: HooksConfig,
  settings: ClaudeCompatibleHookSettings
): HooksConfig {
  return restoreModelBadgeStatusLine(config, settings).config
}

export function removeBadgedStatusLine(
  config: HooksConfig,
  settings: ClaudeCompatibleHookSettings
): { config: HooksConfig; changed: boolean } {
  const badge = restoreModelBadgeStatusLine(config, settings)
  const removed = removeManagedStatusLine(badge.config, getStatusLineScriptFileName(settings))
  return { config: removed.config, changed: badge.changed || removed.changed }
}
