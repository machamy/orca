import type { ClaudeManagedAccount, ClaudeManagedAccountSummary } from '../managed-account-types'

/** Fork: what a Claude account runs on when it has no `claude login` sign-in. */
export type ClaudeSavedCredentialKind = 'api-key' | 'oauth-token'

const OAUTH_TOKEN_PREFIX = 'sk-ant-oat'
const CREDENTIAL_PATTERN = /^[A-Za-z0-9_-]{20,512}$/

export function isAcceptableClaudeCredential(credential: string): boolean {
  return CREDENTIAL_PATTERN.test(credential)
}

/** `claude setup-token` tokens start `sk-ant-oat`; anything else is read as an API key. */
export function claudeSavedCredentialKind(credential: string): ClaudeSavedCredentialKind {
  return credential.trim().startsWith(OAUTH_TOKEN_PREFIX) ? 'oauth-token' : 'api-key'
}

function isSavedCredentialKind(value: unknown): value is ClaudeSavedCredentialKind {
  return value === 'api-key' || value === 'oauth-token'
}

/** Saved records name the kind in `authMethod`; account lists name it in a field of their own. */
export function savedClaudeCredentialOf(account: object): ClaudeSavedCredentialKind | null {
  const listed = 'savedCredentialKind' in account ? account.savedCredentialKind : undefined
  const saved = 'authMethod' in account ? account.authMethod : undefined
  return [listed, saved].find(isSavedCredentialKind) ?? null
}

/** Phones reject a whole account list over one `authMethod` they don't know. */
export function savedClaudeCredentialSummary(
  account: ClaudeManagedAccount
): Partial<Pick<ClaudeManagedAccountSummary, 'authMethod' | 'savedCredentialKind' | 'apiKeyHint'>> {
  const savedCredentialKind = savedClaudeCredentialOf(account)
  return savedCredentialKind
    ? { authMethod: 'unknown', savedCredentialKind, apiKeyHint: account.apiKeyHint }
    : {}
}

/** Upstream's email match, except that a pasted credential's `email` is only the name it was given. */
export function isSameClaudeLoginEmail(left: { email: string }, right: { email: string }): boolean {
  return (
    !savedClaudeCredentialOf(left) &&
    !savedClaudeCredentialOf(right) &&
    left.email.trim().toLowerCase() === right.email.trim().toLowerCase()
  )
}
