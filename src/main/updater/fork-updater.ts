import { app, systemPreferences, type BrowserWindow } from 'electron'
import { INTERNAL_UPDATE_FEED_URL } from '../../shared/internal-build'
import type { RemoteServerUpdaterSnapshot } from '../../shared/remote-runtime/host-catalog/remote-server-update'
import type { UpdateCheckOptions } from '../../shared/updater/update-status-types'
import { UpdaterSetup, type UpdaterSetupOptions } from './lifecycle/updater-setup'

/** Internal builds update only from their build-time folder; other fork builds, only when asked. */
export class ForkUpdater extends UpdaterSetup {
  override setupAutoUpdater(mainWindow: BrowserWindow | null, opts?: UpdaterSetupOptions): void {
    super.setupAutoUpdater(mainWindow, opts)
    if (INTERNAL_UPDATE_FEED_URL && app.isPackaged && process.platform === 'darwin') {
      // ShipIt reads this default; replacing the .app folder can detach its Dock pin.
      systemPreferences.setUserDefault('SquirrelMacEnableDirectContentsWrite', 'boolean', true)
    }
  }

  // Upstream looks a bare tag up on GitHub; naming a channel sends it to our refusal.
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
}
