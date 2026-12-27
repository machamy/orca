import { afterEach, expect, it, vi } from 'vitest'
import { getAppEnvironment, setAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { getDefaultSettings } from '../../shared/orca-profiles/constants'
import { settingsFileEnabled } from './settings-file-rollout'

afterEach(() => vi.unstubAllEnvs())

it('keeps settings out of the file that official Orca shares unless a machine asks for it', async () => {
  setAppEnvironment({ ...getAppEnvironment(), getVersion: () => '1.4.324-machamy.41.0.local' })
  const store = { getSettings: () => getDefaultSettings('/unused') }

  for (const value of [undefined, '', 'false']) {
    vi.stubEnv('ORCA_SETTINGS_FILE', value)
    expect(await settingsFileEnabled(store)).toBe(false)
  }

  vi.stubEnv('ORCA_SETTINGS_FILE', '1')
  expect(await settingsFileEnabled(store)).toBe(true)
})
