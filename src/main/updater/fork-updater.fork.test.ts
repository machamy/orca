import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { compareAppVersions } from '../../shared/app-lifecycle/identity/app-version'
import type { UpdateCheckOptions } from '../../shared/updater/update-status-types'
import type { UpdaterSetupOptions } from './lifecycle/updater-setup'
import type * as UpdaterService from './updater-service'

const {
  app,
  autoUpdater,
  chooseLocalBuild,
  fetchNewerReleaseTagsWithReadiness,
  fetchNudge,
  resolveHostPinnedRemoteTarget,
  setUserDefault,
  settings
} = await vi.hoisted(async () => {
  const { EventEmitter } = await import('node:events')
  const settings: { officialUpdateChecks?: boolean } = {}
  return {
    app: Object.assign(new EventEmitter(), { isPackaged: true, getVersion: () => '1.0.51' }),
    autoUpdater: Object.assign(new EventEmitter(), {
      setFeedURL: vi.fn<(options: unknown) => void>(),
      checkForUpdates: vi.fn<() => Promise<unknown>>(),
      downloadUpdate: vi.fn(async () => [])
    }),
    chooseLocalBuild: vi.fn(async () => ({ version: '1.0.61', close: async () => {} })),
    fetchNewerReleaseTagsWithReadiness: vi.fn(async () => ({ state: 'ready', tags: ['v1.0.61'] })),
    fetchNudge: vi.fn(async () => null),
    // Finds the build, so a lost refusal goes on to check for it.
    resolveHostPinnedRemoteTarget: vi.fn(async () => ({
      kind: 'ready',
      tag: 'v1.0.61',
      includePrerelease: false,
      delayedUpdate: null
    })),
    setUserDefault: vi.fn(),
    settings
  }
})

vi.mock('electron', async () => {
  const { EventEmitter } = await import('node:events')
  return {
    app,
    autoUpdater: new EventEmitter(),
    powerMonitor: new EventEmitter(),
    systemPreferences: { setUserDefault }
  }
})
vi.mock('../startup/main-process-state', () => ({
  mainProcessState: { isQuitting: false, nativeSettings: { getSettings: () => settings } }
}))
vi.mock('./electron-updater-loader', () => ({ loadElectronAutoUpdater: () => autoUpdater }))
vi.mock('./lifecycle/electron-updater-proxy-session')
vi.mock('./mac-install/macos-shipit-scheduling', () => ({ configureMacShipItScheduling: vi.fn() }))
vi.mock('./linux-package/linux-update-package-type', () => ({
  getLinuxPackageType: () => 'non-root',
  getLinuxRootPackageType: () => null,
  isExternallyManagedLinuxInstall: () => false
}))
vi.mock('./updater-lifecycle-diagnostics', () => ({ recordUpdaterLifecycle: vi.fn() }))
vi.mock('./nudges/nudge-campaign', () => ({ fetchNudge, shouldApplyNudge: () => false }))
vi.mock('./releases/updater-changelog', () => ({ fetchChangelog: async () => null }))
vi.mock('./releases/updater-prerelease-feed', () => ({ fetchNewerReleaseTagsWithReadiness }))
vi.mock('./releases/updater-pinned-remote-target', () => ({ resolveHostPinnedRemoteTarget }))
vi.mock('../local-builds/local-build-switch', () => ({ chooseLocalBuild }))
vi.mock('../local-builds/local-build-feed-server', () => ({
  startLocalBuildFeed: async () => ({ url: 'http://127.0.0.1:1234/token/', close: async () => {} })
}))

const INTERNAL_URL = 'https://updates.example.test/orca'
const REFUSED = { state: 'not-available', userInitiated: true }
const internalFeed = expect.objectContaining({ url: INTERNAL_URL })
const officialFeed = expect.objectContaining({
  url: 'https://github.com/stablyai/orca/releases/download/v1.0.61'
})

let feedsAtCheck: unknown[] = []
let offeredVersion: string | null = null

async function startBuild(
  feedUrl: string | null,
  { platform = 'win32', ...options }: UpdaterSetupOptions & { platform?: NodeJS.Platform } = {}
): Promise<typeof UpdaterService> {
  vi.stubGlobal('ORCA_INTERNAL_UPDATE_FEED_URL', feedUrl)
  vi.resetModules()
  const updater = await import('./updater-service')
  vi.spyOn(process, 'platform', 'get').mockReturnValue(platform)
  updater.setupAutoUpdater(null, { getLastUpdateCheckAt: Date.now, ...options })
  await vi.advanceTimersByTimeAsync(0)
  return updater
}

beforeAll(async () => {
  await import('./updater-service')
})

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  app.removeAllListeners()
  autoUpdater.removeAllListeners()
  delete settings.officialUpdateChecks
  feedsAtCheck = []
  offeredVersion = null
  autoUpdater.checkForUpdates.mockImplementation(async () => {
    feedsAtCheck.push(autoUpdater.setFeedURL.mock.lastCall?.[0])
    autoUpdater.emit('checking-for-update')
    autoUpdater.emit(offeredVersion ? 'update-available' : 'update-not-available', {
      version: offeredVersion ?? '1.0.51'
    })
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

// Official Orca installed over an internal build takes the fork off that machine.
describe('internal build', () => {
  it('reads only its own folder, unasked and from the menu', async () => {
    const updater = await startBuild(INTERNAL_URL, { getLastUpdateCheckAt: () => null })
    updater.checkForUpdatesFromMenu({ includePrerelease: true })
    await vi.advanceTimersByTimeAsync(0)

    expect(feedsAtCheck).toEqual([internalFeed, internalFeed])
    expect(await updater.listAvailableReleaseBuilds('stable')).toEqual([])
    expect(fetchNewerReleaseTagsWithReadiness).not.toHaveBeenCalled()
    expect(fetchNudge).not.toHaveBeenCalled()
  })

  it.each<{ request: string; options: UpdateCheckOptions }>([
    { request: 'a version', options: { targetTag: 'v1.0.61' } },
    { request: 'a channel and version', options: { channel: 'stable', targetTag: 'v1.0.61' } }
  ])('refuses $request chosen by name', async ({ options }) => {
    const updater = await startBuild(INTERNAL_URL)
    updater.checkForUpdatesFromMenu(options)
    await vi.advanceTimersByTimeAsync(0)

    expect(updater.getUpdateStatus()).toEqual(REFUSED)
    expect(resolveHostPinnedRemoteTarget).not.toHaveBeenCalled()
    expect(feedsAtCheck).toEqual([])
    expect(autoUpdater.setFeedURL).toHaveBeenLastCalledWith(internalFeed)
  })

  it('answers a version named by a paired device from its own folder', async () => {
    offeredVersion = '1.0.61'
    const updater = await startBuild(INTERNAL_URL)

    const reply = updater.checkForRemoteServerUpdate('runtime-1', { targetTag: 'v1.0.71' })
    await vi.advanceTimersByTimeAsync(0)

    expect(reply.status).toMatchObject({ state: 'checking' })
    expect(reply.pinnedVersion).toBeUndefined()
    expect(updater.getUpdateStatus()).toMatchObject({ state: 'available', version: '1.0.61' })
    expect(resolveHostPinnedRemoteTarget).not.toHaveBeenCalled()
    expect(feedsAtCheck).toEqual([internalFeed])
  })

  it('reads a chosen local build, then its own folder again', async () => {
    const updater = await startBuild(INTERNAL_URL, { platform: 'darwin' })
    updater.checkForUpdatesFromMenu({ localBuild: true })
    await vi.waitFor(() => expect(feedsAtCheck).toHaveLength(1))
    await vi.advanceTimersByTimeAsync(0)
    updater.checkForUpdatesFromMenu()
    await vi.advanceTimersByTimeAsync(0)

    expect(feedsAtCheck).toEqual([
      expect.objectContaining({ url: 'http://127.0.0.1:1234/token/' }),
      internalFeed
    ])
  })

  it('has macOS updates keep the .app folder', async () => {
    await startBuild(INTERNAL_URL, { platform: 'darwin' })

    expect(setUserDefault).toHaveBeenCalledWith(
      'SquirrelMacEnableDirectContentsWrite',
      'boolean',
      true
    )
  })

  it('reads a rebuilt internal version as newer than the last fork build', () => {
    const local = '1.4.246-machamy.24.local.1793609849052.e708fd1c34ba'
    const first = '1.4.246-machamy.25.internal.1793700000000.aaaaaaaaaaaa'
    const rebuilt = '1.4.246-machamy.25.internal.1793700000001.aaaaaaaaaaaa'
    expect(compareAppVersions(first, local)).toBeGreaterThan(0)
    expect(compareAppVersions(rebuilt, first)).toBeGreaterThan(0)
  })
})

it('looks for official releases on a public build only when asked', async () => {
  const updater = await startBuild(null, { platform: 'darwin', getLastUpdateCheckAt: () => null })
  await vi.advanceTimersByTimeAsync(48 * 60 * 60 * 1000)
  app.emit('browser-window-focus')
  await vi.advanceTimersByTimeAsync(0)

  expect(feedsAtCheck).toEqual([])
  expect(fetchNewerReleaseTagsWithReadiness).not.toHaveBeenCalled()
  expect(fetchNudge).not.toHaveBeenCalled()
  expect(setUserDefault).not.toHaveBeenCalled()

  updater.checkForUpdatesFromMenu()
  await vi.advanceTimersByTimeAsync(0)

  expect(feedsAtCheck).toEqual([officialFeed])
})

it('tells of official releases on a public build that once had updates turned off', async () => {
  settings.officialUpdateChecks = true
  offeredVersion = '1.0.61'
  const updater = await startBuild(null, {
    getLastUpdateCheckAt: () => null,
    getAutomaticUpdateMode: () => 'off'
  })

  expect(updater.getUpdateStatus()).toMatchObject({ version: '1.0.61' })
})

describe.each<{ reason: string; options: UpdaterSetupOptions }>([
  { reason: 'set to install automatically', options: { getAutomaticUpdateMode: () => 'auto' } },
  {
    reason: 'whose team requires updates',
    options: { getTeamUpdatePolicy: () => ({ orgIds: ['org'], forceUpdates: true }) }
  }
])('a build $reason', ({ options }) => {
  it.each([
    { outcome: 'downloads from its own folder', feedUrl: INTERNAL_URL, downloads: 1 },
    { outcome: 'only offers official Orca', feedUrl: null, downloads: 0 }
  ])('$outcome', async ({ feedUrl, downloads }) => {
    settings.officialUpdateChecks = true
    offeredVersion = '1.0.61'
    const updater = await startBuild(feedUrl, { getLastUpdateCheckAt: () => null, ...options })

    expect(updater.getUpdateStatus()).toMatchObject({ version: '1.0.61' })
    expect(autoUpdater.downloadUpdate).toHaveBeenCalledTimes(downloads)
  })
})
