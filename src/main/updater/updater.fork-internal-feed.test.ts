import { setImmediate as nextEventLoopTurn } from 'node:timers/promises'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { compareAppVersions } from '../../shared/app-lifecycle/identity/app-version'
import type { ForkUpdaterOptions } from './lifecycle/fork-updater-options'
import type { UpdaterSetupOptions } from './lifecycle/updater-setup'
import { loadUpdaterModule, warmUpdaterModule } from './testing/updater-test-module-loader'
import { updaterMainWindow } from './testing/updater-test-main-window'

const { autoUpdaterMock, moduleFactories, resetUpdaterMocks } = await vi.hoisted(async () =>
  (await import('./testing/updater-test-harness')).createUpdaterMocks()
)
const { fetchNewerReleaseTagsWithReadiness, setUserDefault } = vi.hoisted(() => ({
  fetchNewerReleaseTagsWithReadiness: vi.fn(),
  setUserDefault: vi.fn()
}))

vi.mock('electron', () => ({
  ...moduleFactories.electron(),
  systemPreferences: { setUserDefault }
}))
vi.mock('electron-updater', () => moduleFactories.electronUpdater())
vi.mock('./lifecycle/electron-updater-proxy-session')
vi.mock('./electron-updater-loader', () => moduleFactories.electronUpdaterLoader())
vi.mock('../ipc/pty/provider/kill-all', () => moduleFactories.ptyKillAll())
vi.mock('./linux-package/linux-update-package-type', () => moduleFactories.linuxUpdatePackageType())
vi.mock('./updater-lifecycle-diagnostics', () => moduleFactories.updaterLifecycleDiagnostics())
vi.mock('./releases/updater-changelog', () => moduleFactories.updaterChangelog())
vi.mock('./nudges/nudge-campaign', () => moduleFactories.updaterNudge())
vi.mock('./update-install-exit-watchdog', () => moduleFactories.updateInstallExitWatchdog())
vi.mock('./releases/updater-prerelease-feed', () => ({
  ...moduleFactories.updaterPrereleaseFeed(),
  fetchNewerReleaseTagsWithReadiness
}))
vi.mock('../local-builds/local-build-switch', () => moduleFactories.localBuildSwitch())
vi.mock('../local-builds/local-build-feed-server', () => moduleFactories.localBuildFeedServer())

warmUpdaterModule()

const INTERNAL_FEED = 'https://updates.example.test/orca'
const JUST_CHECKED_AT = Date.UTC(2026, 10, 1)

function internalBuild(lastCheckAt: number | null): UpdaterSetupOptions & ForkUpdaterOptions {
  return { getLastUpdateCheckAt: () => lastCheckAt, internalUpdateFeedUrl: INTERNAL_FEED }
}

function expectInternalFeedInEffect(): void {
  expect(autoUpdaterMock.setFeedURL).toHaveBeenLastCalledWith({
    provider: 'generic',
    url: INTERNAL_FEED,
    useMultipleRangeRequest: false
  })
  expect(fetchNewerReleaseTagsWithReadiness).not.toHaveBeenCalled()
}

// Fork: an internal build and the official feed must never both own /Applications/Orca.app.
describe('updater internal feed (fork)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: JUST_CHECKED_AT })
    resetUpdaterMocks()
    fetchNewerReleaseTagsWithReadiness.mockReset()
    setUserDefault.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('runs the startup check against the internal folder, never the official releases', async () => {
    const { setupAutoUpdater } = await loadUpdaterModule()
    autoUpdaterMock.checkForUpdates.mockImplementation(async () => expectInternalFeedInEffect())
    setupAutoUpdater(updaterMainWindow(vi.fn()), internalBuild(null))
    expectInternalFeedInEffect()

    await vi.waitFor(() => expect(autoUpdaterMock.checkForUpdates).toHaveBeenCalledTimes(1))
    await expect(autoUpdaterMock.checkForUpdates.mock.results[0]?.value).resolves.toBeUndefined()
  })

  it('keeps Check for Updates on the internal folder for every modifier variant', async () => {
    const { setupAutoUpdater, checkForUpdatesFromMenu } = await loadUpdaterModule()
    setupAutoUpdater(updaterMainWindow(vi.fn()), internalBuild(JUST_CHECKED_AT))

    checkForUpdatesFromMenu({ includePrerelease: true })

    await vi.waitFor(() => expect(autoUpdaterMock.checkForUpdates).toHaveBeenCalledTimes(1))
    expectInternalFeedInEffect()
  })

  it.each([
    ['picked in the window', { channel: 'stable' as const, targetTag: 'v1.4.300' }],
    ['asked for by a paired device', { targetTag: 'v1.4.300' }]
  ])('refuses an exact official build %s', async (_who, request) => {
    const { setupAutoUpdater, checkForUpdatesFromMenu, getUpdateStatus } = await loadUpdaterModule()
    setupAutoUpdater(updaterMainWindow(vi.fn()), internalBuild(JUST_CHECKED_AT))

    checkForUpdatesFromMenu(request)
    expect(getUpdateStatus()).toEqual({ state: 'not-available', userInitiated: true })
    await nextEventLoopTurn()

    expect(autoUpdaterMock.checkForUpdates).not.toHaveBeenCalled()
    expectInternalFeedInEffect()
  })

  it('keeps the official feed when the build has no internal folder', async () => {
    const { setupAutoUpdater } = await loadUpdaterModule()
    setupAutoUpdater(updaterMainWindow(vi.fn()), { getLastUpdateCheckAt: () => JUST_CHECKED_AT })

    expect(autoUpdaterMock.setFeedURL).toHaveBeenCalledWith({
      provider: 'generic',
      url: 'https://github.com/stablyai/orca/releases/latest/download',
      useMultipleRangeRequest: false
    })
  })

  it('keeps the .app folder through macOS updates only on internal builds', async () => {
    const platform = vi.spyOn(process, 'platform', 'get').mockReturnValue('darwin')
    try {
      const { setupAutoUpdater } = await loadUpdaterModule()
      setupAutoUpdater(updaterMainWindow(vi.fn()), { getLastUpdateCheckAt: () => JUST_CHECKED_AT })
      expect(setUserDefault).not.toHaveBeenCalled()

      setupAutoUpdater(updaterMainWindow(vi.fn()), internalBuild(JUST_CHECKED_AT))
      expect(setUserDefault).toHaveBeenCalledWith(
        'SquirrelMacEnableDirectContentsWrite',
        'boolean',
        true
      )
    } finally {
      platform.mockRestore()
    }
  })

  it('reads a rebuilt internal version as newer than the last fork build', () => {
    const local = '1.4.246-machamy.24.local.1793609849052.e708fd1c34ba'
    const first = '1.4.246-machamy.25.internal.1793700000000.aaaaaaaaaaaa'
    const rebuilt = '1.4.246-machamy.25.internal.1793700000001.aaaaaaaaaaaa'
    expect(compareAppVersions(first, local)).toBeGreaterThan(0)
    expect(compareAppVersions(rebuilt, first)).toBeGreaterThan(0)
  })
})
