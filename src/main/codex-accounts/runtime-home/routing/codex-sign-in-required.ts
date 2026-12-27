import { join } from 'node:path'
import { isCodexAccessTokenAccount } from '#shared/agent-accounts/codex/codex-access-token'
import type { CodexManagedAccount } from '#shared/agent-accounts/managed-account-types'
import { normalizeRuntimePathForComparison } from '#shared/file-access/cross-platform-path'
import { getAppEnvironment } from '#shared/app-lifecycle/app-environment'
import {
  ManagedCodexHomeTemporarilyUnavailableError,
  MISSING_MANAGED_HOME_MESSAGE,
  UntrustedManagedCodexHomeError
} from '../../managed-homes/host-codex-managed-home-ownership'

const SETTINGS_PAGE = 'Settings > AI Provider Accounts'

function signInAgain(account: CodexManagedAccount): string {
  const what = isCodexAccessTokenAccount(account)
    ? 'Replace its access token'
    : 'Sign in to it again'
  return `${what} in ${SETTINGS_PAGE}, then try again.`
}

const samePath = (left: string, right: string): boolean =>
  normalizeRuntimePathForComparison(left) === normalizeRuntimePathForComparison(right)

/** The selected account has no login: the launch stops, and the account stays selected. */
export class CodexSignInRequiredError extends Error {
  constructor(account: CodexManagedAccount) {
    super(`The selected Codex account is signed out. ${signInAgain(account)}`)
  }
}

/** The selected account's folder is gone or not provably Orca's: nothing runs in it or in another
 *  account's place, and the account stays selected. */
export class CodexAccountHomeUnusableError extends ManagedCodexHomeTemporarilyUnavailableError {
  /** A CODEX_HOME that does not exist, so a Codex started by hand refuses instead of using System default. */
  readonly refusedHome: string

  constructor(account: CodexManagedAccount, reason: string) {
    const missing = reason === MISSING_MANAGED_HOME_MESSAGE
    // Signing in again makes the folder anew only at this path.
    const userData = getAppEnvironment().getPath('userData')
    const expectedHome = join(userData, 'codex-accounts', account.id, 'home')
    super(
      missing && samePath(account.managedHomePath, expectedHome)
        ? `The selected Codex account's folder is missing. ${signInAgain(account)}`
        : `Orca can't verify this Codex account's folder. Remove and re-add it, or switch, in ${SETTINGS_PAGE}.`
    )
    this.refusedHome = missing ? account.managedHomePath : `${account.managedHomePath}-unverified`
  }
}

/** Either refusal, after a new chat's create answered with its words alone. */
export class CodexChatRefusedError extends Error {}

const ACCOUNT_REFUSALS = [
  CodexSignInRequiredError,
  CodexAccountHomeUnusableError,
  CodexChatRefusedError
]

/** Raised only before anything starts. */
export function isCodexAccountRefusal(error: unknown): boolean {
  return ACCOUNT_REFUSALS.some((refusal) => error instanceof refusal)
}

/** The CODEX_HOME for whatever is not a Codex launch itself: it still starts, and only Codex refuses. */
export function refusedCodexHome(error: unknown): string | null {
  return error instanceof CodexAccountHomeUnusableError ? error.refusedHome : null
}

/** The CODEX_HOME for a new terminal: a plain shell opens even when a Codex launch would be refused. */
export async function homeForTerminal(
  launchesCodex: boolean,
  select: () => string | null | undefined | Promise<string | null>
): Promise<string | null | undefined> {
  try {
    return await select()
  } catch (error) {
    const refused = launchesCodex ? null : refusedCodexHome(error)
    if (refused === null) {
      throw error
    }
    return refused
  }
}

/** Why signing in again can't reuse the account's folder, with what to do instead. */
export function reauthenticationError(account: CodexManagedAccount, error: unknown): unknown {
  return error instanceof UntrustedManagedCodexHomeError
    ? new CodexAccountHomeUnusableError(account, error.message)
    : error
}

/** Names the account whose login stayed away through every wait of one launch. */
export function codexSignInRequired(
  accounts: readonly CodexManagedAccount[] | undefined,
  home: string | null
): CodexSignInRequiredError | undefined {
  const account = accounts?.find(
    (entry) =>
      home !== null && entry.managedHomeRuntime !== 'wsl' && samePath(entry.managedHomePath, home)
  )
  return account && new CodexSignInRequiredError(account)
}
