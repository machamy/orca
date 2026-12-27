import type { CodexRateLimitAccountsState } from '../managed-account-types'

/** What the person needs to approve a device code sign-in elsewhere. */
export type CodexDeviceCodePrompt = {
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
