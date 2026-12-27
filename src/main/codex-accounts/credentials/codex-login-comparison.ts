import type { CodexManagedAccount } from '#shared/agent-accounts/managed-account-types'
import { isPlainRecord } from '#shared/validation/plain-record'
import { readCodexAuthIdentity, type CodexAuthIdentity } from './codex-auth-identity'
import { savedCodexUser } from './saved-codex-user'

type Comparison = 'same' | 'other' | 'unclear'
type KnownLogin = {
  userId: string | null | undefined
  email: string
  workspaces: [provider: string | null | undefined, workspace: string | null | undefined]
}

/**
 * Whether an approved login is `account`'s own: the same person in the same workspace, going by its
 * row and by `savedLogin`, the auth.json its home holds (null without one, undefined if unreadable).
 */
export function compareCodexLogin(
  approved: CodexAuthIdentity,
  account: CodexManagedAccount,
  savedLogin: string | null | undefined
): Comparison {
  const row: KnownLogin = {
    userId: savedCodexUser(account)?.id,
    email: account.email.trim(),
    workspaces: [account.providerAccountId?.trim(), account.workspaceAccountId?.trim()]
  }
  const saved = readSavedIdentity(savedLogin)
  if (saved === 'signed-out') {
    return compare(approved, row)
  }
  if (saved === 'unknown') {
    const result = compare(approved, row)
    // An email alone can't tell whose login the home holds.
    return result === 'same' && !row.userId ? 'unclear' : result
  }
  // An id is one exact text, so even another case makes it doubtful whose login the home holds.
  const otherUserId = row.userId && saved.chatgptUserId && row.userId !== saved.chatgptUserId
  if (otherUserId || compare(saved, row) === 'other') {
    return 'unclear'
  }
  return compare(approved, {
    userId: row.userId ?? saved.chatgptUserId,
    email: row.email,
    workspaces: [
      row.workspaces[0] || saved.providerAccountId,
      row.workspaces[1] || saved.workspaceAccountId
    ]
  })
}

function compare(found: CodexAuthIdentity, known: KnownLogin): Comparison {
  const [provider, workspace] = known.workspaces
  const results = [
    known.userId
      ? compareField(known.userId, found.chatgptUserId)
      : compareField(known.email, found.email),
    provider || workspace
      ? compareField(provider, found.providerAccountId)
      : found.providerAccountId || found.workspaceAccountId
        ? 'unclear'
        : 'same',
    compareField(workspace, found.workspaceAccountId)
  ]
  return results.find((is) => is === 'other') ?? results.find((is) => is === 'unclear') ?? 'same'
}

function compareField(
  known: string | null | undefined,
  found: string | null | undefined
): Comparison {
  if (!known || known === found) {
    return 'same'
  }
  return found && known.toLowerCase() !== found.toLowerCase() ? 'other' : 'unclear'
}

function readSavedIdentity(
  login: string | null | undefined
): CodexAuthIdentity | 'signed-out' | 'unknown' {
  if (login === undefined) {
    return 'unknown'
  }
  if (login === null || !login.trim()) {
    return 'signed-out'
  }
  let auth: unknown
  try {
    auth = JSON.parse(login)
  } catch {
    return 'unknown'
  }
  const identity = readCodexAuthIdentity(login)
  if (
    identity &&
    (identity.chatgptUserId ||
      identity.email ||
      identity.providerAccountId ||
      identity.workspaceAccountId)
  ) {
    return identity
  }
  if (!isPlainRecord(auth)) {
    return 'unknown'
  }
  const { auth_mode: _mode, last_refresh: _refreshed, ...credentials } = auth
  return holdsValue(credentials) ? 'unknown' : 'signed-out'
}

function holdsValue(value: unknown): boolean {
  return typeof value === 'object' && value !== null
    ? Object.values(value).some(holdsValue)
    : value !== null && value !== undefined && value !== ''
}
