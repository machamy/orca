import { systemPreferences } from 'electron'
import { UpdaterReleaseFeed } from './updater-release-feed'
import type { UpdateCheckVariant } from '../lifecycle/updater-types'
import { getGenericUpdateFeedOptions } from '../updater-generic-feed-options'

const OFFICIAL_RELEASE_FEED_URL = 'https://github.com/stablyai/orca/releases/latest/download'

/** Fork: where updates come from and whether Orca looks for them unasked. */
export type ForkUpdaterOptions = {
  isAutomaticUpdateCheckEnabled?: () => boolean
  internalUpdateFeedUrl?: string | null
}

export abstract class UpdaterInternalFeedPin extends UpdaterReleaseFeed {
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

  // Internal builds read latest-mac.yml from their build-time folder instead of GitHub releases.
  protected override async pinDefaultReleaseFeed(
    variant: UpdateCheckVariant = 'default'
  ): Promise<'ready' | 'not-available'> {
    return this.pinInternalUpdateFeed() ? 'ready' : super.pinDefaultReleaseFeed(variant)
  }

  private pinInternalUpdateFeed(): boolean {
    if (!this.internalUpdateFeedUrl) {
      return false
    }
    this.getAutoUpdater().setFeedURL(getGenericUpdateFeedOptions(this.internalUpdateFeedUrl))
    return true
  }
}
