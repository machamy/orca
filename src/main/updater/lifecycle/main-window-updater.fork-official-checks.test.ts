import { describe, expect, it, vi } from 'vitest'
import type { NativeSettingsProjection } from '../../core-desktop/native-settings-projection'

vi.mock('electron', () => ({ app: {}, ipcMain: {} }))
vi.mock('../../ipc/ui', () => ({
  isTrustedUIRenderer: () => true,
  getTrustedUIRendererWindow: () => null
}))
vi.mock('../../startup/diagnostics/startup-diagnostics', () => ({
  logStartupMilestone: vi.fn()
}))

import { buildUpdaterSetupOptions } from './main-window-updater'

function settingsReturning(settings: Record<string, unknown>) {
  const store = {
    getSettings: vi.fn((): Record<string, unknown> => settings),
    getUI: vi.fn(() => ({})),
    requestCoreWrite: vi.fn()
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the options read only these settings methods.
  return store as unknown as NativeSettingsProjection
}

describe('main window updater official-check gate (fork)', () => {
  it('wires the official-update-check gate and the internal feed from settings', () => {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the policy module is read only inside callbacks this test never runs.
    const policy = {} as Parameters<typeof buildUpdaterSetupOptions>[1]
    const off = buildUpdaterSetupOptions(settingsReturning({}), policy)
    expect(off.internalUpdateFeedUrl).toBeNull()
    expect(off.isAutomaticUpdateCheckEnabled?.()).toBe(false)

    const on = buildUpdaterSetupOptions(settingsReturning({ officialUpdateChecks: true }), policy)
    expect(on.isAutomaticUpdateCheckEnabled?.()).toBe(true)

    const auto = buildUpdaterSetupOptions(settingsReturning({ automaticUpdates: true }), policy)
    expect(auto.getAutomaticUpdates?.()).toBe(false)
  })
})
