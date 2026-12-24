import type { ClaudeRateLimitAccountsState } from '../../shared/agent-accounts/managed-account-types'
import { ClaudeApiKeyAccounts, type ClaudeApiKeyAccountRequest } from './claude-api-key-account'
import { deleteClaudeApiKey } from './claude-api-key-store'
import { ClaudeAccountService } from './service'

/** Fork: upstream's account service plus accounts that run on a pasted API key or OAuth token. */
export class ForkClaudeAccountService extends ClaudeAccountService {
  // Brackets reach upstream's private members; renaming one there still fails the type check here.
  addApiKeyAccount(request: ClaudeApiKeyAccountRequest): Promise<ClaudeRateLimitAccountsState> {
    const accounts = new ClaudeApiKeyAccounts({
      store: this['store'],
      rateLimits: this['rateLimits'],
      runtimeAuth: this['runtimeAuth'],
      selection: this['selection']
    })
    this['supersedePendingLogin']()
    return this['mutateAccounts'](() => accounts.add(request))
  }

  /** The key goes last, so an account whose removal failed keeps working. */
  override async removeAccount(accountId: string): Promise<ClaudeRateLimitAccountsState> {
    const keyHome =
      this['selection'].findAccount(accountId)?.authMethod === 'api-key'
        ? this['runtimeAuth'].router.accountHome(accountId)
        : null
    const next = await super.removeAccount(accountId)
    if (keyHome) {
      await deleteClaudeApiKey(accountId, keyHome).catch((error: unknown) => {
        console.warn('[claude-accounts] Could not delete a removed account API key:', error)
      })
    }
    return next
  }
}
