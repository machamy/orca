import { ipcMain, type IpcMain } from 'electron'
import type { ForkCodexAccountService } from '../../codex-accounts/fork-codex-account-service'
import type { CodexAccessTokenRequest } from '#shared/agent-accounts/codex/codex-access-token'

/** Fork: saves a pasted Codex access token as an account on this device; a window cancels only its own request. */
export function registerCodexAccessTokenHandler(
  codexAccounts: Pick<ForkCodexAccountService, 'saveAccessToken'>,
  ipc: Pick<IpcMain, 'handle'> = ipcMain
): void {
  const running = new Map<string, AbortController>()
  ipc.handle(
    'codexAccounts:saveAccessToken',
    async ({ sender }, requestId: string, request: CodexAccessTokenRequest) => {
      const key = `${sender.id}:${requestId}`
      const cancel = new AbortController()
      const stop = (): void => cancel.abort()
      running.set(key, cancel)
      sender.once('destroyed', stop)
      try {
        return await codexAccounts.saveAccessToken(request, cancel.signal)
      } finally {
        running.delete(key)
        sender.off('destroyed', stop)
      }
    }
  )
  ipc.handle('codexAccounts:cancelAccessToken', ({ sender }, requestId: string) => {
    running.get(`${sender.id}:${requestId}`)?.abort()
  })
}
