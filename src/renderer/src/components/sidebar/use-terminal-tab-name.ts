import { useLiveTerminalTabTitle } from '@/store/keyed-subscriptions/use-keyed-store-hooks'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { TerminalTab } from '../../../../shared/workspace-layout/terminal-tab-types'
import { resolveTerminalTabTitle } from '../../../../shared/workspace-layout/tab-groups/tab-title-resolution'

/** A terminal tab's name as the tab bar shows it. */
export function useTerminalTabName(tab: TerminalTab | undefined): string {
  const title = useLiveTerminalTabTitle(tab?.id, tab?.title ?? '')
  const generatedTitlesEnabled = useAppStoreKey(
    'settings',
    (settings) => settings?.tabAutoGenerateTitle === true
  )
  return tab ? resolveTerminalTabTitle({ ...tab, title }, generatedTitlesEnabled, title) : ''
}
