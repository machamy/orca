import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import type { SettingsSearchEntry } from '../search/settings-search'
import { getChatBehaviorSearchEntries as getUpstreamEntries } from './chat-behavior-search'
import { getChatShellCommandTurnSearchEntry } from './chat-shell-command-turn-search'

/** Upstream's chat behavior entries, then the entry of the row we add after them. */
export function getChatBehaviorSearchEntries(
  ...args: Parameters<typeof getUpstreamEntries>
): SettingsSearchEntry[] {
  const entries = getUpstreamEntries(...args)
  return isWebClientLocation() ? entries : [...entries, getChatShellCommandTurnSearchEntry()]
}
