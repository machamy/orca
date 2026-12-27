import { ipcRenderer } from 'electron'
import type { ClaudeRateLimitAccountsState } from '#shared/agent-accounts/managed-account-types'
import type {
  CodexAccessTokenRequest,
  CodexAccessTokenResult
} from '#shared/agent-accounts/codex/codex-access-token'
import { agentModelBadgeApi, type AgentModelBadgeApi } from './agent-model-badge-bridge'
import type { UnityApi } from './unity-api'

/** Every `window.api` namespace the fork adds; upstream's entry and type each name this once. */
export type ForkPreloadApi = {
  unity: UnityApi
  agentModelBadge: AgentModelBadgeApi
  claudeApiKeys: {
    /** Saves a pasted API key or OAuth token as a Claude account on this device. */
    add: (account: { label: string; apiKey: string }) => Promise<ClaudeRateLimitAccountsState>
  }
  codexAccessTokens: {
    /** Saves a pasted Codex access token as an account on this device, or replaces one's token. */
    save: (requestId: string, request: CodexAccessTokenRequest) => Promise<CodexAccessTokenResult>
    /** Stops this window's `save` of that id; other windows' requests go on. */
    cancel: (requestId: string) => Promise<void>
  }
}

export const forkApi: ForkPreloadApi = {
  unity: {
    worktreeStatus: (args) => ipcRenderer.invoke('unity:worktreeStatus', args),
    seedWorktreeCache: (args) => ipcRenderer.invoke('unity:seedWorktreeCache', args),
    openProject: (args) => ipcRenderer.invoke('unity:openProject', args),
    applyWorktreeTint: (args) => ipcRenderer.invoke('unity:applyWorktreeTint', args),
    openInRider: (args) => ipcRenderer.invoke('unity:openInRider', args),
    onAutoSeedOffer: (callback) => {
      const listener = (
        _event: Electron.IpcRendererEvent,
        offer: { repoId: string; worktreePath: string }
      ) => callback(offer)
      ipcRenderer.on('ui:unityAutoSeedOffer', listener)
      return () => ipcRenderer.removeListener('ui:unityAutoSeedOffer', listener)
    }
  },
  agentModelBadge: agentModelBadgeApi,
  claudeApiKeys: {
    add: (account) => ipcRenderer.invoke('claudeAccounts:addApiKey', account)
  },
  codexAccessTokens: {
    save: (requestId, request) =>
      ipcRenderer.invoke('codexAccounts:saveAccessToken', requestId, request),
    cancel: (requestId) => ipcRenderer.invoke('codexAccounts:cancelAccessToken', requestId)
  }
}
