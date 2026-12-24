import { app, systemPreferences, type BrowserWindow } from 'electron'
import { INTERNAL_UPDATE_FEED_URL } from '../../shared/internal-build'
import type { RemoteServerUpdaterSnapshot } from '../../shared/remote-runtime/host-catalog/remote-server-update'
import type { AutomaticUpdateMode } from '../../shared/updater/automatic-update-mode'
import type { ReleaseBuild, ReleaseChannel } from '../../shared/updater/release-channel'
import type { UpdateCheckOptions, UpdateStatus } from '../../shared/updater/update-status-types'
import { mainProcessState } from '../startup/main-process-state'
import { UpdaterSetup, type UpdaterSetupOptions } from './lifecycle/updater-setup'
import type { UpdateCheckVariant } from './lifecycle/updater-types'
import type { ReleaseBuildListOptions } from './releases/updater-release-build-cache'
import { isTeamUpdatesDisabled } from './releases/updater-release-policy'
import { getGenericUpdateFeedOptions } from './updater-generic-feed-options'

const REFUSED: UpdateStatus = { state: 'not-available', userInitiated: true }

// A fork build reads as older than the same official release, so an unasked check would offer that.
function mayCheckUnasked(): boolean {
  return (
    INTERNAL_UPDATE_FEED_URL !== null ||
    mainProcessState.nativeSettings?.getSettings().officialUpdateChecks === true
  )
}

/** Internal builds update only from their build-time folder; other fork builds, only when asked. */
export class ForkUpdater extends UpdaterSetup {
  override setupAutoUpdater(mainWindow: BrowserWindow | null, opts?: UpdaterSetupOptions): void {
    super.setupAutoUpdater(mainWindow, opts)
    if (!INTERNAL_UPDATE_FEED_URL || !app.isPackaged) {
      return
    }
    this.pinInternalFeed()
    if (process.platform === 'darwin') {
      // ShipIt reads this default; replacing the .app folder can detach its Dock pin.
      systemPreferences.setUserDefault('SquirrelMacEnableDirectContentsWrite', 'boolean', true)
    }
  }

  // Upstream looks a bare tag up on GitHub; naming a channel sends it to the refusal below.
  override checkForUpdatesFromMenu(options?: UpdateCheckOptions): void {
    super.checkForUpdatesFromMenu(
      INTERNAL_UPDATE_FEED_URL && options?.targetTag?.trim()
        ? { ...options, channel: options.channel ?? 'stable' }
        : options
    )
  }

  // An internal host installs only from its own folder, whichever release a paired device resolved.
  override checkForRemoteServerUpdate(
    runtimeId: string,
    options?: UpdateCheckOptions
  ): RemoteServerUpdaterSnapshot {
    return super.checkForRemoteServerUpdate(
      runtimeId,
      INTERNAL_UPDATE_FEED_URL ? { ...options, targetTag: undefined } : options
    )
  }

  override async listAvailableReleaseBuilds(
    channel: ReleaseChannel,
    options?: ReleaseBuildListOptions
  ): Promise<ReleaseBuild[]> {
    return INTERNAL_UPDATE_FEED_URL ? [] : super.listAvailableReleaseBuilds(channel, options)
  }

  // An unattended install would put official Orca over the fork; the notify switch alone turns checks off.
  protected override getEffectiveAutomaticUpdateMode(): AutomaticUpdateMode {
    return INTERNAL_UPDATE_FEED_URL || this.isTeamUpdatesDisabled()
      ? super.getEffectiveAutomaticUpdateMode()
      : 'notify'
  }

  // A required update installs without asking, and on a public build that is official Orca.
  protected override isRequiredTeamUpdate(version: string): boolean {
    return INTERNAL_UPDATE_FEED_URL !== null && super.isRequiredTeamUpdate(version)
  }

  // Team rules approve official tags, which our folder never has; "no updates" still counts.
  protected override allowsCurrentTeamUpdate(version: string): boolean {
    return INTERNAL_UPDATE_FEED_URL && this.activeUpdateSource === 'release'
      ? !isTeamUpdatesDisabled(this.getTeamUpdatePolicy?.(), app.getVersion())
      : super.allowsCurrentTeamUpdate(version)
  }

  protected override areBackgroundUpdateChecksEnabled(): boolean {
    return mayCheckUnasked() && super.areBackgroundUpdateChecksEnabled()
  }

  // Campaigns announce official releases.
  protected override async checkForUpdateNudge(): Promise<void> {
    if (!INTERNAL_UPDATE_FEED_URL && mayCheckUnasked()) {
      await super.checkForUpdateNudge()
    }
  }

  protected override async pinDefaultReleaseFeed(
    variant: UpdateCheckVariant = 'default'
  ): Promise<'ready' | 'not-available'> {
    return INTERNAL_UPDATE_FEED_URL ? 'ready' : super.pinDefaultReleaseFeed(variant)
  }

  protected override async checkForPinnedBuild(
    channel: ReleaseChannel,
    tag: string
  ): Promise<void> {
    if (INTERNAL_UPDATE_FEED_URL) {
      this.sendStatus(REFUSED)
      return
    }
    await super.checkForPinnedBuild(channel, tag)
  }

  // Every check passes here last, so one that slips past a refusal still reads the internal folder.
  protected override launchUpdateCheck(attemptId: number): Promise<unknown> {
    this.pinInternalFeed()
    return super.launchUpdateCheck(attemptId)
  }

  private pinInternalFeed(): void {
    if (INTERNAL_UPDATE_FEED_URL && this.activeUpdateSource !== 'local') {
      this.getAutoUpdater().setFeedURL(getGenericUpdateFeedOptions(INTERNAL_UPDATE_FEED_URL))
    }
  }
}
