import { INTERNAL_UPDATE_FEED_URL, IS_INTERNAL_BUILD } from '../../../shared/internal-build'
import {
  resolveAutomaticUpdateMode,
  type AutomaticUpdateMode
} from '../../../shared/updater/automatic-update-mode'
import type { NativeSettingsProjection } from '../../core-desktop/native-settings-projection'
import type { UpdaterSetupOptions } from './updater-setup'

export type ForkUpdaterOptions = {
  isAutomaticUpdateCheckEnabled?: () => boolean
  internalUpdateFeedUrl?: string | null
}

/** Fork: open-source builds never look for or install official Orca unasked, which would replace the fork. */
export function forkUpdaterOptions(
  nativeSettings: Pick<NativeSettingsProjection, 'getSettings'>
): ForkUpdaterOptions &
  Pick<UpdaterSetupOptions, 'getAutomaticUpdateMode' | 'getAutomaticUpdates'> {
  const getAutomaticUpdateMode = (): AutomaticUpdateMode => {
    const mode = resolveAutomaticUpdateMode(nativeSettings.getSettings())
    return mode === 'auto' && !IS_INTERNAL_BUILD ? 'notify' : mode
  }
  return {
    getAutomaticUpdateMode,
    getAutomaticUpdates: () => getAutomaticUpdateMode() === 'auto',
    isAutomaticUpdateCheckEnabled: () =>
      IS_INTERNAL_BUILD || nativeSettings.getSettings().officialUpdateChecks === true,
    internalUpdateFeedUrl: INTERNAL_UPDATE_FEED_URL
  }
}
