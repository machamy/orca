import { getClaudeProfileRouter } from '../../../claude-accounts/profiles/routing/claude-profile-installed-router'
import type { ClaudeRuntimeAuthPreparation } from '../../../claude-accounts/runtime-auth/runtime-auth-types'
import { savedClaudeCredentialOf } from '../../../../shared/agent-accounts/claude/claude-saved-credential'
import type { ProviderRateLimits } from '../../../../shared/agent-usage/rate-limits/rate-limit-types'
import { CLAUDE_NON_SUBSCRIPTION_USAGE_MESSAGE, makeClaudeUsageResult } from './claude-usage-result'

/** Fork: a pasted key or token works, though its folder holds no login to read usage with. */
export function savedCredentialUsage(
  auth: ClaudeRuntimeAuthPreparation | undefined
): ProviderRateLimits | null {
  const accountId = auth?.readingAccount?.accountId
  const account = accountId ? getClaudeProfileRouter()?.savedAccount(accountId) : null
  const kind = account ? savedClaudeCredentialOf(account) : null
  if (!kind) {
    return null
  }
  const metadata = { authProvenance: auth?.provenance, attemptedSources: [] }
  // Not `apiKeyBilling`: its cost estimate counts every account's sessions on this computer.
  return kind === 'api-key'
    ? makeClaudeUsageResult('error', CLAUDE_NON_SUBSCRIPTION_USAGE_MESSAGE, {
        ...metadata,
        failureKind: 'usage-unavailable'
      })
    : makeClaudeUsageResult('error', 'Claude usage updates the next time Claude runs.', {
        ...metadata,
        // Only a running Claude reports a pasted token's usage, as with a login only Claude can renew.
        failureKind: 'stale-token'
      })
}
