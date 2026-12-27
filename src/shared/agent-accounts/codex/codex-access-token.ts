import type { CodexRateLimitAccountsState } from '../managed-account-types'

export const CODEX_ACCESS_TOKEN_KIND = 'access-token'
export const CODEX_ACCESS_TOKEN_PAGE_URL = 'https://chatgpt.com/admin/access-tokens'
export const MAX_CODEX_ACCESS_TOKEN_LABEL_LENGTH = 60

// `at-…` is what ChatGPT issues now; the older kind is a three-part JWT.
const PERSONAL_ACCESS_TOKEN_PATTERN = /^at-[\w.~+/=-]{8,4096}$/
const AGENT_IDENTITY_JWT_PATTERN = /^[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}$/

export function isCodexPersonalAccessToken(token: string): boolean {
  return PERSONAL_ACCESS_TOKEN_PATTERN.test(token)
}

export function isAcceptableCodexAccessToken(token: string): boolean {
  return isCodexPersonalAccessToken(token) || AGENT_IDENTITY_JWT_PATTERN.test(token)
}

/** Fork: whether a Codex account runs on a pasted access token instead of a sign-in. */
export function isCodexAccessTokenAccount(account: object): boolean {
  return 'savedCredentialKind' in account && account.savedCredentialKind === CODEX_ACCESS_TOKEN_KIND
}

export type CodexAccessTokenFailure =
  | 'malformed'
  | 'rejected'
  | 'unreachable'
  | 'cli-missing'
  | 'cli-too-old'
  | 'login-disabled'
  | 'other-workspace'
  | 'keyring-only'
  | 'cancelled'
  | 'failed'

export type CodexAccessTokenRequest = {
  label: string
  token: string
  /** Replaces this account's token instead of adding an account. */
  accountId?: string
}

/** Failures travel as codes, so nothing the CLI printed can carry the token to a window. */
export type CodexAccessTokenResult =
  | { ok: true; state: CodexRateLimitAccountsState }
  | { ok: false; failure: CodexAccessTokenFailure }
