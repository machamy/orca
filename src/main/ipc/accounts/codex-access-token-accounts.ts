import { ipcMain, type IpcMain } from 'electron'
import type { ForkCodexAccountService } from '../../codex-accounts/fork-codex-account-service'
import type { CodexAccessTokenRequest } from '#shared/agent-accounts/codex/codex-access-token'
import { windowOwnedRequests } from './window-owned-requests'

/** Fork: saves a pasted Codex access token as an account on this device; a window cancels only its own request. */
export function registerCodexAccessTokenHandler(
  codexAccounts: Pick<ForkCodexAccountService, 'saveAccessToken'>,
  ipc: Pick<IpcMain, 'handle'> = ipcMain
): void {
  const requests = windowOwnedRequests()
  ipc.handle(
    'codexAccounts:saveAccessToken',
    ({ sender }, requestId: string, request: CodexAccessTokenRequest) =>
      requests.run(sender, requestId, (signal, onSaving) =>
        codexAccounts.saveAccessToken(request, signal, onSaving)
      )
  )
  ipc.handle('codexAccounts:cancelAccessToken', ({ sender }, requestId: string) =>
    requests.cancel(sender, requestId)
  )
}
