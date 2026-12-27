import { ipcRenderer } from 'electron'
import type { ClaudeRateLimitAccountsState } from '#shared/agent-accounts/managed-account-types'
import type {
  CodexAccessTokenRequest,
  CodexAccessTokenResult
} from '#shared/agent-accounts/codex/codex-access-token'
import {
  CODEX_DEVICE_CODE_PROMPT_CHANNEL,
  type CodexDeviceCodePrompt,
  type CodexDeviceCodeResult
} from '#shared/agent-accounts/codex/codex-device-code'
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
  codexDeviceCodes: {
    /** Adds a Codex account on this device, or signs `accountId` in again, with a code approved in any browser. */
    signIn: (
      requestId: string,
      onPrompt: (prompt: CodexDeviceCodePrompt) => void,
      accountId?: string
    ) => Promise<CodexDeviceCodeResult>
    /** Stops this window's `signIn` of that id. */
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
  },
  codexDeviceCodes: {
    signIn: async (requestId, onPrompt, accountId) => {
      const listener = (
        _event: Electron.IpcRendererEvent,
        promptedId: string,
        prompt: CodexDeviceCodePrompt
      ): void => {
        if (promptedId === requestId) {
          onPrompt(prompt)
        }
      }
      ipcRenderer.on(CODEX_DEVICE_CODE_PROMPT_CHANNEL, listener)
      try {
        return await ipcRenderer.invoke('codexAccounts:signInWithDeviceCode', requestId, accountId)
      } finally {
        ipcRenderer.removeListener(CODEX_DEVICE_CODE_PROMPT_CHANNEL, listener)
      }
    },
    cancel: (requestId) => ipcRenderer.invoke('codexAccounts:cancelDeviceCode', requestId)
  }
}
