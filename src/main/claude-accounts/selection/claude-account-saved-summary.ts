import type {
  ClaudeManagedAccount,
  ClaudeManagedAccountSummary
} from '../../../shared/agent-accounts/managed-account-types'
import { savedClaudeManagedAccountSummary } from './observed-claude-managed-login'

/** Fork: upstream's saved summary plus the pasted key's last characters. */
export function savedClaudeAccountSummary(
  account: ClaudeManagedAccount,
  displayNames: Parameters<typeof savedClaudeManagedAccountSummary>[1]
): ClaudeManagedAccountSummary {
  const summary = savedClaudeManagedAccountSummary(account, displayNames)
  return account.apiKeyHint ? { ...summary, apiKeyHint: account.apiKeyHint } : summary
}
