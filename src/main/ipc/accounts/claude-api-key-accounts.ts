import { ipcMain } from 'electron'
import type { ClaudeApiKeyAccountRequest } from '../../claude-accounts/claude-api-key-account'
import type { ForkClaudeAccountService } from '../../claude-accounts/fork-claude-account-service'

/** Fork: saves a pasted API key or OAuth token as a Claude account on this device. */
export function registerClaudeApiKeyAccountHandler(
  claudeAccounts: Pick<ForkClaudeAccountService, 'addApiKeyAccount'>
): void {
  ipcMain.handle('claudeAccounts:addApiKey', (_event, request: ClaudeApiKeyAccountRequest) =>
    claudeAccounts.addApiKeyAccount(request)
  )
}
