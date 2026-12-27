import { isCodexAccessTokenAccount } from '#shared/agent-accounts/codex/codex-access-token'
import type { CodexManagedAccount } from '#shared/agent-accounts/managed-account-types'

/** Shorter than a launch's second wait, so the first refused launch already names the reason. */
export const LAUNCH_ABSENCE_GRACE_MS = 1_000

/** The selected account has no login: the launch stops, and the account stays selected. */
export class CodexSignInRequiredError extends Error {
  constructor(account: CodexManagedAccount) {
    super(
      `The selected Codex account is signed out. ${
        isCodexAccessTokenAccount(account) ? 'Replace its access token' : 'Sign in to it again'
      } in Settings > AI Provider Accounts, then try again.`
    )
  }
}
