import { UpdaterSetup } from './lifecycle/updater-setup'

/** Everything the fork changes about updates, layered over upstream's updater. */
export class ForkUpdater extends UpdaterSetup {
  // With automatic checks off (open-source builds by default), even a forced check would pull official Orca.
  protected override areBackgroundUpdateChecksEnabled(): boolean {
    return this.isAutomaticUpdateCheckEnabled() && super.areBackgroundUpdateChecksEnabled()
  }
}
