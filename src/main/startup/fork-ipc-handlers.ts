import {
  broadcastClaudeStatusLineModel,
  registerAgentModelBadgeSnapshotHandler
} from '../agent-hooks/claude-statusline-model-broadcast'
import { setClaudeStatusLineModelListener } from '../agent-hooks/server/server-claude-model-badge-route'
import { registerClaudeApiKeyAccountHandler } from '../ipc/accounts/claude-api-key-accounts'
import { registerUnityWorktreeHandlers } from '../ipc/unity-worktree'

/** Fork: main-process IPC the fork adds, registered once at startup outside upstream's handler lists. */
export function registerForkIpcHandlers(
  claudeAccounts: Parameters<typeof registerClaudeApiKeyAccountHandler>[0]
): void {
  setClaudeStatusLineModelListener(broadcastClaudeStatusLineModel)
  registerAgentModelBadgeSnapshotHandler()
  registerUnityWorktreeHandlers()
  registerClaudeApiKeyAccountHandler(claudeAccounts)
}
