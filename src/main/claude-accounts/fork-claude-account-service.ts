import type { ClaudeRateLimitAccountsState } from '../../shared/agent-accounts/managed-account-types'
import { ClaudeApiKeyAccounts, type ClaudeApiKeyAccountRequest } from './claude-api-key-account'
import { CLAUDE_API_KEY_KEYCHAIN_SERVICE, deleteClaudeApiKey } from './claude-api-key-store'
import { ClaudeAccountService } from './service'

/** Fork: upstream's account service plus accounts that run on a pasted API key or OAuth token. */
export class ForkClaudeAccountService extends ClaudeAccountService {
  /** Removed accounts whose key the Keychain kept, with the folder each one had. */
  private readonly leftoverKeyHomes = new Map<string, string>()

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

  /** The key goes once the account is gone: one whose removal failed keeps working. */
  override async removeAccount(accountId: string): Promise<ClaudeRateLimitAccountsState> {
    const leftoverKeyHome = this.leftoverKeyHomes.get(accountId)
    const keyHome =
      this['selection'].findAccount(accountId)?.authMethod === 'api-key'
        ? this['runtimeAuth'].router.accountHome(accountId)
        : leftoverKeyHome
    try {
      return leftoverKeyHome ? this.listAccounts() : await super.removeAccount(accountId)
    } finally {
      // A removal can report an error after the account is already gone.
      if (keyHome && !this['selection'].findAccount(accountId)) {
        this.leftoverKeyHomes.set(accountId, keyHome)
        await deleteClaudeApiKey(accountId, keyHome).catch((error: unknown) => {
          throw new Error(
            `The account is gone, but its key could not be deleted ("${CLAUDE_API_KEY_KEYCHAIN_SERVICE}"). Press Remove once more to try again.`,
            { cause: error }
          )
        })
        this.leftoverKeyHomes.delete(accountId)
      }
    }
  }
}
