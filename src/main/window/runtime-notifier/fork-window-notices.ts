import { MAIN_WINDOW_KEY } from '../../../shared/window-ownership/window-claims'
import type { RuntimeNotifier } from '../../runtime/client/events/runtime-notifier-contract'
import { agentLaunchWindowNotices } from '../renderer-relays/agent-launch-tab-publish-relay'
import type { createRuntimeNotifierTargets } from './runtime-notifier-targets'

/** Fork: upstream's launch notices plus the Unity cache offer, which only the main window asks. */
export function forkWindowNotices(targets: ReturnType<typeof createRuntimeNotifierTargets>) {
  return {
    ...agentLaunchWindowNotices(targets),
    unityAutoSeedOffer: (offer) => {
      const mainWindow = targets.resolveLiveWindow(MAIN_WINDOW_KEY)
      targets.sendToWindow(mainWindow, 'ui:unityAutoSeedOffer', offer)
    }
  } satisfies Partial<RuntimeNotifier>
}
