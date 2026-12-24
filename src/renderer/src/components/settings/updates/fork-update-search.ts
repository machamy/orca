import { forkTranslate } from '@/i18n/fork-translate'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import { useAppStore } from '@/store'
import { IS_INTERNAL_BUILD, IS_PUBLIC_FORK_BUILD } from '../../../../../shared/internal-build'
import { normalizeUpdateDelayDays } from '../../../../../shared/updater/update-delay'
import { forkSearchKeyword } from '../search/fork-search-keyword'
import type { SettingsSearchEntry } from '../search/settings-search'
import { translateSearchKeyword } from '../search/settings-search-keywords'
import { getAutomaticUpdatesSearchEntry, getUpdateDelaySearchEntry } from './updates-search'

export const getOfficialUpdateChecksSearchEntry = createLocalizedCatalog(
  (): SettingsSearchEntry => ({
    title: forkTranslate(
      'auto.components.settings.OfficialUpdateChecksSetting.title',
      'Notify about official Orca releases'
    ),
    description: forkTranslate(
      'auto.components.settings.OfficialUpdateChecksSetting.description',
      'Checks for official Orca releases in the background and shows an update card. Off by default in this fork build, because installing one replaces the fork. Check for Updates still works.'
    ),
    keywords: [
      ...translateSearchKeyword('settings.general.search.keywords.update', 'update'),
      ...forkSearchKeyword(
        'auto.components.settings.OfficialUpdateChecksSetting.officialKeyword',
        'official'
      )
    ]
  })
)

/** Internal builds take each version at once, but a saved delay still holds back paired official hosts. */
export function showsUpdateDelay(): boolean {
  return (
    !IS_INTERNAL_BUILD ||
    normalizeUpdateDelayDays(useAppStore.getState().settings?.updateDelayDays) > 0
  )
}

/** Upstream's entries without the rows this build hides, and with the one it adds. */
export function forkUpdateSearchEntries(entries: SettingsSearchEntry[]): SettingsSearchEntry[] {
  if (IS_INTERNAL_BUILD) {
    return showsUpdateDelay()
      ? entries
      : entries.filter((entry) => entry !== getUpdateDelaySearchEntry())
  }
  return IS_PUBLIC_FORK_BUILD
    ? [
        getOfficialUpdateChecksSearchEntry(),
        ...entries.filter((entry) => entry !== getAutomaticUpdatesSearchEntry())
      ]
    : entries
}
