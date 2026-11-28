import { app, systemPreferences } from 'electron'
import { UpdaterInstallExecution } from '../lifecycle/updater-install-execution'
import { AUTO_UPDATE_CHECK_INTERVAL_MS } from '../lifecycle/updater-state'
import { requiredMinimumVersion, type TeamUpdatePolicy } from './updater-release-policy'

const OFFICIAL_RELEASE_FEED_URL = 'https://github.com/stablyai/orca/releases/latest/download'

/** Fork: where updates come from and whether Orca looks for them unasked. */
export type ForkUpdaterOptions = {
  isAutomaticUpdateCheckEnabled?: () => boolean
  internalUpdateFeedUrl?: string | null
}

export abstract class UpdaterInternalFeedPin extends UpdaterInstallExecution {
  protected configureForkUpdater(opts?: ForkUpdaterOptions): void {
    this.isAutomaticUpdateCheckEnabled = opts?.isAutomaticUpdateCheckEnabled ?? (() => true)
    this.internalUpdateFeedUrl = opts?.internalUpdateFeedUrl ?? null
  }

  // ShipIt reads this default; replacing the .app folder can detach its Dock pin.
  protected keepInternalAppFolderOnInstall(): void {
    if (process.platform === 'darwin' && this.internalUpdateFeedUrl) {
      systemPreferences.setUserDefault('SquirrelMacEnableDirectContentsWrite', 'boolean', true)
    }
  }

  protected releaseFeedUrl(): string {
    return this.internalUpdateFeedUrl ?? OFFICIAL_RELEASE_FEED_URL
  }

  // With automatic checks off (open-source builds by default), even a forced check would pull official Orca.
  protected startupCheckDue(
    msSinceLastCheck: number,
    policy: TeamUpdatePolicy | undefined
  ): boolean {
    return (
      this.isAutomaticUpdateCheckEnabled() &&
      (msSinceLastCheck >= AUTO_UPDATE_CHECK_INTERVAL_MS ||
        Boolean(policy?.forceUpdates) ||
        Boolean(requiredMinimumVersion(policy, app.getVersion())))
    )
  }

  // Fork: internal builds read latest-mac.yml from their build-time folder instead of GitHub releases.
  protected pinInternalUpdateFeed(): boolean {
    if (!this.internalUpdateFeedUrl) {
      return false
    }
    this.getAutoUpdater().setFeedURL({ provider: 'generic', url: this.internalUpdateFeedUrl })
    return true
  }
}
