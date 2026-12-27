import { MAIN_WINDOW_KEY } from '#shared/window-ownership/window-claims'
import {
  broadcastClaudeStatusLineModel,
  registerAgentModelBadgeSnapshotHandler
} from '../agent-hooks/claude-statusline-model-broadcast'
import { setClaudeStatusLineModelListener } from '../agent-hooks/server/server-claude-model-badge-route'
import { registerClaudeApiKeyAccountHandler } from '../ipc/accounts/claude-api-key-accounts'
import { registerCodexAccessTokenHandler } from '../ipc/accounts/codex-access-token-accounts'
import { registerCodexDeviceCodeHandler } from '../ipc/accounts/codex-device-code-accounts'
import { registerUnityWorktreeHandlers } from '../ipc/unity-worktree'
import { setUnityAutoSeedOfferListener } from '../runtime/runtime-local-worktree-unity-seed'
import { appWindowByKey } from '../window/app-window-registry'
import { getRuntimeTrackedWindowSet } from '../window/runtime-tracked-windows'

/** Fork: main-process IPC the fork adds, registered once at startup outside upstream's handler lists. */
export function registerForkIpcHandlers(
  claudeAccounts: Parameters<typeof registerClaudeApiKeyAccountHandler>[0],
  codexAccounts: Parameters<typeof registerCodexAccessTokenHandler>[0] &
    Parameters<typeof registerCodexDeviceCodeHandler>[0]
): void {
  setClaudeStatusLineModelListener(broadcastClaudeStatusLineModel)
  registerAgentModelBadgeSnapshotHandler()
  registerUnityWorktreeHandlers()
  registerClaudeApiKeyAccountHandler(claudeAccounts)
  registerCodexAccessTokenHandler(codexAccounts)
  registerCodexDeviceCodeHandler(codexAccounts)
  // Only the main window asks, whichever window or CLI created the worktree.
  setUnityAutoSeedOfferListener((runtime, offer) => {
    const window = appWindowByKey(MAIN_WINDOW_KEY)?.window
    if (window) {
      getRuntimeTrackedWindowSet(runtime).sendToDeliveryWindow(
        window,
        'ui:unityAutoSeedOffer',
        offer
      )
    }
  })
}
