import type React from 'react'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useForkTranslate } from '@/i18n/use-fork-translate'
import { useTranslate } from '@/i18n/use-translate'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { forkSearchKeyword } from '../search/fork-search-keyword'
import { translateSearchKeyword } from '../search/settings-search-keywords'
import { SettingsSwitchRow } from '../form-controls/SettingsFormControls'
import { Button } from '../../ui/button'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { IS_INTERNAL_BUILD } from '../../../../../shared/internal-build'

const FORK_GITHUB_URL = 'https://github.com/machamy/orca'

function InternalBuildUpdateNotice(): React.JSX.Element {
  const forkT = useForkTranslate()
  return (
    <p className="text-xs text-muted-foreground">
      {forkT(
        'auto.components.settings.OfficialUpdateChecksSetting.internalBuild',
        'Internal build. New versions come from the company update folder, and official Orca releases are never offered.'
      )}
    </p>
  )
}

/** Fork: automatic checks for official Orca releases, off unless turned on here. */
export function OfficialUpdateChecksSetting(): React.JSX.Element {
  if (IS_INTERNAL_BUILD) {
    return <InternalBuildUpdateNotice />
  }
  return (
    <>
      <OfficialUpdateChecksSwitch />
      <ForkUpdatesNotice />
    </>
  )
}

function ForkUpdatesNotice(): React.JSX.Element {
  const forkT = useForkTranslate()
  return (
    <div className="flex items-center justify-between gap-3">
      <p className="text-xs text-muted-foreground">
        {forkT(
          'auto.components.settings.OfficialUpdateChecksSetting.forkUpdates',
          'This fork has no automatic updates. New versions are on GitHub.'
        )}
      </p>
      <Button variant="outline" size="xs" onClick={() => openAppHttpLink(FORK_GITHUB_URL)}>
        {forkT('auto.components.settings.OfficialUpdateChecksSetting.openGitHub', 'Open GitHub')}
      </Button>
    </div>
  )
}

function OfficialUpdateChecksSwitch(): React.JSX.Element {
  const t = useTranslate()
  const forkT = useForkTranslate()
  const enabled = useAppStoreKey('settings', (settings) => settings?.officialUpdateChecks === true)
  const updateSettings = appStoreActions.updateSettings
  const title = forkT(
    'auto.components.settings.OfficialUpdateChecksSetting.title',
    'Notify about official Orca releases'
  )
  const description = forkT(
    'auto.components.settings.OfficialUpdateChecksSetting.description',
    'Checks for official Orca releases in the background and shows an update card. Off by default in this fork build, because installing one replaces the fork. Check for Updates still works.'
  )
  return (
    <SearchableSetting
      title={title}
      description={description}
      keywords={[
        ...translateSearchKeyword(
          'settings.general.search.keywords.update',
          'update',
          undefined,
          t
        ),
        ...forkSearchKeyword(
          'auto.components.settings.OfficialUpdateChecksSetting.officialKeyword',
          'official',
          forkT
        )
      ]}
    >
      <SettingsSwitchRow
        label={title}
        description={description}
        checked={enabled}
        onChange={() => void updateSettings({ officialUpdateChecks: !enabled })}
      />
    </SearchableSetting>
  )
}
