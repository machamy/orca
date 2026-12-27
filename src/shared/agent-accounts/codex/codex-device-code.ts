import type { CodexRateLimitAccountsState } from '../managed-account-types'

/** The one page a window opens or copies for a device code. */
export const CODEX_DEVICE_CODE_PAGE_URL = 'https://auth.openai.com/codex/device'

/** What the person needs to approve a device code sign-in elsewhere. */
export type CodexDeviceCodePrompt = {
  /** As the CLI printed it: some page of auth.openai.com. */
  url: string
  userCode: string
  /** When Orca stops waiting, just before OpenAI stops taking the code. */
  expiresAt: number
}

export type CodexDeviceCodeFailure =
  | 'not-enabled'
  | 'refused'
  | 'expired'
  | 'unreachable'
  | 'cli-missing'
  | 'cli-too-old'
  | 'login-disabled'
  | 'other-workspace'
  | 'keyring-only'
  | 'other-account'
  | 'unclear-account'
  | 'cancelled'
  | 'superseded'
  | 'unrestored'
  | 'overtaken'
  | 'failed'

/** Failures travel as codes: what the CLI printed also holds the one-time code. */
export type CodexDeviceCodeResult =
  | { ok: true; state: CodexRateLimitAccountsState }
  | { ok: false; failure: CodexDeviceCodeFailure }

/** Carries a sign-in's prompt from main to the window that asked for it. */
export const CODEX_DEVICE_CODE_PROMPT_CHANNEL = 'codexAccounts:deviceCodePrompt'

/** Tells the window that asked for a device code or a token that its sign-in is being saved. */
export const CODEX_SIGN_IN_SAVING_CHANNEL = 'codexAccounts:signInSaving'
