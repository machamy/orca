import { ipcMain } from 'electron'
import type { ForkCodexAccountService } from '../../codex-accounts/fork-codex-account-service'
import type { CodexAccessTokenRequest } from '../../../shared/agent-accounts/codex/codex-access-token'

/** Fork: saves a pasted Codex access token as an account on this device. */
export function registerCodexAccessTokenHandler(
  codexAccounts: Pick<ForkCodexAccountService, 'saveAccessToken'>
): void {
  ipcMain.handle('codexAccounts:saveAccessToken', (_event, request: CodexAccessTokenRequest) =>
    codexAccounts.saveAccessToken(request)
  )
}
