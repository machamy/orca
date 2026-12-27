import type { CodexManagedAccount } from '#shared/agent-accounts/managed-account-types'
import type { CodexAuthIdentity } from './codex-auth-identity'
import { matchesNamedCodexIdentity } from './managed-codex-auth-readiness'
import { savedCodexUser } from './saved-codex-user'

/** Whether a login is `account`'s own: the same person in the same workspace. A shared workspace alone is not enough. */
export function compareCodexLogin(
  identity: CodexAuthIdentity,
  account: CodexManagedAccount
): 'same' | 'other' | 'unclear' {
  if (matchesNamedCodexIdentity(identity, account)) {
    return 'same'
  }
  const user = savedCodexUser(account)
  return differs(account.providerAccountId, identity.providerAccountId) ||
    differs(account.workspaceAccountId, identity.workspaceAccountId) ||
    (user ? differs(user.id, identity.chatgptUserId) : differs(account.email, identity.email))
    ? 'other'
    : 'unclear'
}

function differs(saved: string | null | undefined, found: string | null | undefined): boolean {
  return Boolean(saved?.trim() && found && saved.trim().toLowerCase() !== found.toLowerCase())
}
