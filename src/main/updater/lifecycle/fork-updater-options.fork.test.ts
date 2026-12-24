import { expect, it } from 'vitest'
import { getDefaultSettings } from '../../../shared/orca-profiles/constants'
import type { GlobalSettings } from '../../../shared/settings/global-settings-types'
import { forkUpdaterOptions } from './fork-updater-options'

const optionsFor = (settings: Partial<GlobalSettings>) =>
  forkUpdaterOptions({ getSettings: () => ({ ...getDefaultSettings('/home/me'), ...settings }) })

it('leaves official Orca alone in an open-source build unless its checks are turned on', () => {
  const byDefault = optionsFor({ automaticUpdates: true })
  expect(byDefault.internalUpdateFeedUrl).toBeNull()
  expect(byDefault.isAutomaticUpdateCheckEnabled?.()).toBe(false)
  expect(byDefault.getAutomaticUpdates?.()).toBe(false)

  const turnedOn = optionsFor({ automaticUpdates: true, officialUpdateChecks: true })
  expect(turnedOn.isAutomaticUpdateCheckEnabled?.()).toBe(true)
  expect(turnedOn.getAutomaticUpdateMode?.()).toBe('notify')
})
