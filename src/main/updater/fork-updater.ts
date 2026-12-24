import { app, systemPreferences, type BrowserWindow } from 'electron'
import type { ReleaseBuild, ReleaseChannel } from '../../shared/updater/release-channel'
import type { UpdateCheckOptions } from '../../shared/updater/update-status-types'
import type { ForkUpdaterOptions } from './lifecycle/fork-updater-options'
import { UpdaterSetup, type UpdaterSetupOptions } from './lifecycle/updater-setup'
import type { UpdateCheckVariant } from './lifecycle/updater-types'
import type { ReleaseBuildListOptions } from './releases/updater-release-build-cache'
import { getGenericUpdateFeedOptions } from './updater-generic-feed-options'

/** Everything the fork changes about updates, layered over upstream's updater. */
export class ForkUpdater extends UpdaterSetup {
  private isAutomaticUpdateCheckEnabled: () => boolean = () => true
  private internalUpdateFeedUrl: string | null = null

  override setupAutoUpdater(
    mainWindow: BrowserWindow | null,
    opts?: UpdaterSetupOptions & ForkUpdaterOptions
  ): void {
    this.isAutomaticUpdateCheckEnabled = opts?.isAutomaticUpdateCheckEnabled ?? (() => true)
    this.internalUpdateFeedUrl = opts?.internalUpdateFeedUrl ?? null
    super.setupAutoUpdater(mainWindow, opts)
    if (!this.internalUpdateFeedUrl || !app.isPackaged) {
      return
    }
    if (process.platform === 'darwin') {
      // ShipIt reads this default; replacing the .app folder can detach its Dock pin.
      systemPreferences.setUserDefault('SquirrelMacEnableDirectContentsWrite', 'boolean', true)
    }
    if (this.activeUpdateSource === 'release') {
      this.pinInternalUpdateFeed(this.internalUpdateFeedUrl)
    }
  }

  // Even a forced background check would pull official Orca while these checks are off.
  protected override areBackgroundUpdateChecksEnabled(): boolean {
    return this.isAutomaticUpdateCheckEnabled() && super.areBackgroundUpdateChecksEnabled()
  }

  protected override async pinDefaultReleaseFeed(
    variant?: UpdateCheckVariant
  ): Promise<'ready' | 'not-available'> {
    if (!this.internalUpdateFeedUrl) {
      return super.pinDefaultReleaseFeed(variant)
    }
    this.pinInternalUpdateFeed(this.internalUpdateFeedUrl)
    return 'ready'
  }

  // Campaigns announce official releases.
  protected override async checkForUpdateNudge(): Promise<void> {
    if (!this.internalUpdateFeedUrl && this.isAutomaticUpdateCheckEnabled()) {
      await super.checkForUpdateNudge()
    }
  }

  override async listAvailableReleaseBuilds(
    channel: ReleaseChannel,
    options?: ReleaseBuildListOptions
  ): Promise<ReleaseBuild[]> {
    return this.internalUpdateFeedUrl ? [] : super.listAvailableReleaseBuilds(channel, options)
  }

  // A paired client names an official release by its tag alone, which would skip the refusal below.
  override checkForUpdatesFromMenu(options?: UpdateCheckOptions): void {
    super.checkForUpdatesFromMenu(
      this.internalUpdateFeedUrl && options?.targetTag
        ? { ...options, channel: options.channel ?? 'stable' }
        : options
    )
  }

  protected override async checkForPinnedBuild(
    channel: ReleaseChannel,
    tag: string
  ): Promise<void> {
    if (this.internalUpdateFeedUrl) {
      this.sendStatus({ state: 'not-available', userInitiated: true })
      return
    }
    await super.checkForPinnedBuild(channel, tag)
  }

  private pinInternalUpdateFeed(url: string): void {
    this.getAutoUpdater().setFeedURL(getGenericUpdateFeedOptions(url))
  }
}
