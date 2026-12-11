import { IS_INTERNAL_BUILD } from '../../../shared/internal-build'
import {
  resolveAutomaticUpdateMode,
  type AutomaticUpdateMode
} from '../../../shared/updater/automatic-update-mode'

/** Fork: open-source builds never auto-install, which would put official Orca over the fork. */
export function resolveForkAutomaticUpdateMode(
  settings: Parameters<typeof resolveAutomaticUpdateMode>[0]
): AutomaticUpdateMode {
  const mode = resolveAutomaticUpdateMode(settings)
  return mode === 'auto' && !IS_INTERNAL_BUILD ? 'notify' : mode
}
