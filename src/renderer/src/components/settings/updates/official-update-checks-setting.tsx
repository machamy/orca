import type React from 'react'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useForkTranslate } from '@/i18n/use-fork-translate'
import { useTranslate } from '@/i18n/use-translate'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { SettingsSwitchRow } from '../form-controls/SettingsFormControls'
import { Button } from '../../ui/button'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { IS_INTERNAL_BUILD, IS_PUBLIC_FORK_BUILD } from '../../../../../shared/internal-build'
import { getOfficialUpdateChecksSearchEntry } from './fork-update-search'

const FORK_GITHUB_URL = 'https://github.com/machamy/orca'

function InternalBuildUpdateNotice(): React.JSX.Element {
  const forkT = useForkTranslate()
  return (
    <p data-settings-row="" className="py-3 text-xs text-muted-foreground">
      {forkT(
        'auto.components.settings.OfficialUpdateChecksSetting.internalBuild',
        'Internal build. New versions come from the company update folder, and official Orca releases are never offered.'
      )}
    </p>
  )
}

/** Fork: automatic checks for official Orca releases, off unless turned on here. */
export function OfficialUpdateChecksSetting(): React.JSX.Element | null {
  if (IS_INTERNAL_BUILD) {
    return <InternalBuildUpdateNotice />
  }
  // A browser cannot tell which build serves it, nor change that build's setting.
  if (!IS_PUBLIC_FORK_BUILD) {
    return null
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
    <div data-settings-row="" className="flex items-center justify-between gap-3 py-2">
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
  const entry = getOfficialUpdateChecksSearchEntry(useTranslate())
  const enabled = useAppStoreKey('settings', (settings) => settings?.officialUpdateChecks === true)
  const updateSettings = appStoreActions.updateSettings
  return (
    <SearchableSetting {...entry}>
      <SettingsSwitchRow
        label={entry.title}
        description={entry.description}
        checked={enabled}
        onChange={() => void updateSettings({ officialUpdateChecks: !enabled })}
      />
    </SearchableSetting>
  )
}
