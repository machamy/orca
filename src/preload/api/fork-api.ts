import { ipcRenderer } from 'electron'
import type { ClaudeRateLimitAccountsState } from '#shared/agent-accounts/managed-account-types'
import type {
  CodexAccessTokenRequest,
  CodexAccessTokenResult
} from '#shared/agent-accounts/codex/codex-access-token'
import {
  CODEX_DEVICE_CODE_PROMPT_CHANNEL,
  CODEX_SIGN_IN_SAVING_CHANNEL,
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
    /** Saves a pasted Codex access token as an account on this device, or replaces one's token. `onSaving`: it was accepted, and a cancel can come too late. */
    save: (
      requestId: string,
      request: CodexAccessTokenRequest,
      onSaving?: () => void
    ) => Promise<CodexAccessTokenResult>
    /** Stops this window's `save` of that id; other windows' requests go on. */
    cancel: (requestId: string) => Promise<void>
  }
  codexDeviceCodes: {
    /** Adds a Codex account on this device, or signs `accountId` in again, with a code approved in any browser. */
    signIn: (
      requestId: string,
      on: { onPrompt: (prompt: CodexDeviceCodePrompt) => void; onSaving?: () => void },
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
    save: (requestId, request, onSaving) =>
      hearAbout(requestId, { [CODEX_SIGN_IN_SAVING_CHANNEL]: onSaving }, () =>
        ipcRenderer.invoke('codexAccounts:saveAccessToken', requestId, request)
      ),
    cancel: (requestId) => ipcRenderer.invoke('codexAccounts:cancelAccessToken', requestId)
  },
  codexDeviceCodes: {
    signIn: (requestId, { onPrompt, onSaving }, accountId) =>
      hearAbout(
        requestId,
        {
          [CODEX_DEVICE_CODE_PROMPT_CHANNEL]: onPrompt,
          [CODEX_SIGN_IN_SAVING_CHANNEL]: onSaving
        },
        () => ipcRenderer.invoke('codexAccounts:signInWithDeviceCode', requestId, accountId)
      ),
    cancel: (requestId) => ipcRenderer.invoke('codexAccounts:cancelDeviceCode', requestId)
  }
}

/** Runs `request` and passes on what main sends about it meanwhile, by channel. */
async function hearAbout<T>(
  requestId: string,
  heard: Record<string, ((message: CodexDeviceCodePrompt) => void) | undefined>,
  request: () => Promise<T>
): Promise<T> {
  const listeners = Object.entries(heard).map(([channel, handle]) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      aboutId: string,
      message: CodexDeviceCodePrompt
    ): void => {
      if (aboutId === requestId) {
        handle?.(message)
      }
    }
    ipcRenderer.on(channel, listener)
    return () => ipcRenderer.removeListener(channel, listener)
  })
  try {
    return await request()
  } finally {
    listeners.forEach((stop) => stop())
  }
}
