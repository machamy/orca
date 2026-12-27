import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import {
  CODEX_ACCESS_TOKEN_KIND,
  CODEX_TOKEN_ACCOUNT_SIGN_IN_MESSAGE,
  isAcceptableCodexAccessToken,
  isCodexAccessTokenAccount,
  isCodexAccessTokenLabelSecret,
  MAX_CODEX_ACCESS_TOKEN_LABEL_LENGTH,
  type CodexAccessTokenRequest,
  type CodexAccessTokenResult
} from '#shared/agent-accounts/codex/codex-access-token'
import type {
  CodexManagedAccount,
  CodexRateLimitAccountsState
} from '#shared/agent-accounts/managed-account-types'
import { replaceCodexAuth } from '../codex/structured/launch/codex-auth-epoch'
import { CodexAccountRegistration } from './account-management/codex-account-registration'
import { getCodexSelectionTargetForAccount } from './account-management/runtime-selection'
import { CodexAccessTokenError, logInWithCodexAccessToken } from './login/codex-access-token-login'
import {
  applyCodexLogin,
  readSavedCodexLogin,
  undoCodexLogin,
  type AppliedCodexLogin
} from './login/codex-saved-login-file'
import { CodexSignInRequests } from './login/codex-sign-in-requests'
import { CodexAccountService } from './service'

/** The login the CLI left, once it proved to hold the pasted token. */
type CheckedLogin = { login: string | null }
/** What a replacement has written so far, so that only this is undone. */
type AppliedReplacement = {
  login?: AppliedCodexLogin
  row?: { before: CodexManagedAccount | undefined; wrote: CodexManagedAccount | undefined }
}

// Brackets below reach upstream's private members; renaming one there still fails the type check here.

/** Fork: upstream's account service plus accounts that run on a pasted Codex access token. */
export class ForkCodexAccountService extends CodexAccountService {
  private readonly signInRequests = new CodexSignInRequests(this['mutations'], this['signIn'])

  /** Adds an account on this device from a pasted token, or replaces `accountId`'s token. */
  async saveAccessToken(
    request: CodexAccessTokenRequest,
    signal: AbortSignal
  ): Promise<CodexAccessTokenResult> {
    const token = request.token.trim()
    const label = request.label.trim()
    if (!isAcceptableCodexAccessToken(token)) {
      return { ok: false, failure: 'malformed' }
    }
    if (!request.accountId && isCodexAccessTokenLabelSecret(label, token)) {
      return { ok: false, failure: 'token-as-name' }
    }
    if (!label || label.length > MAX_CODEX_ACCESS_TOKEN_LABEL_LENGTH) {
      return { ok: false, failure: 'failed' }
    }
    this['supersedePendingLogin'](true)
    try {
      const state = await this['serializeMutation'](async () => {
        assertNotCancelled(signal)
        return request.accountId
          ? this.replaceToken(request.accountId, token, signal)
          : this.addToken(label, token, signal)
      })
      return { ok: true, state }
    } catch (error) {
      if (error instanceof CodexAccessTokenError) {
        return { ok: false, failure: error.failure }
      }
      throw error
    }
  }

  override addAccount(
    ...args: Parameters<CodexAccountService['addAccount']>
  ): Promise<CodexRateLimitAccountsState> {
    return this.signInRequests.track(() => super.addAccount(...args))
  }

  override async reauthenticateAccount(
    ...args: Parameters<CodexAccountService['reauthenticateAccount']>
  ): Promise<CodexRateLimitAccountsState> {
    this.assertHasSignIn(args[0])
    return this.signInRequests.track(() => super.reauthenticateAccount(...args))
  }

  override async signInWithDeviceCode(
    ...args: Parameters<CodexAccountService['signInWithDeviceCode']>
  ): Promise<CodexRateLimitAccountsState> {
    this.assertHasSignIn(args[1])
    return this.signInRequests.track(() => super.signInWithDeviceCode(...args), args[0].signal)
  }

  override cancelPendingLogin(): boolean {
    return this.signInRequests.cancel()
  }

  /** A sign-in would replace the token and leave an ordinary account under the token's name. */
  private assertHasSignIn(accountId: string | undefined): void {
    const account = this['store']
      .getSettings()
      .codexManagedAccounts.find((entry) => entry.id === accountId)
    if (account && isCodexAccessTokenAccount(account)) {
      throw new Error(CODEX_TOKEN_ACCOUNT_SIGN_IN_MESSAGE)
    }
  }

  private async addToken(
    label: string,
    token: string,
    signal: AbortSignal
  ): Promise<CodexRateLimitAccountsState> {
    let accountHome: string | undefined
    const checked: CheckedLogin = { login: null }
    try {
      return await this.tokenRegistration(label, signal, checked).add(
        { runtime: 'host' },
        async (home) => {
          accountHome = home
          checked.login = await logInWithCodexAccessToken(home, token, signal)
        }
      )
    } catch (error) {
      // Upstream keeps a home it couldn't read; the token in it must still go.
      if (accountHome) {
        await rm(join(accountHome, 'auth.json'), { force: true })
      }
      throw error
    }
  }

  private async replaceToken(
    accountId: string,
    token: string,
    signal: AbortSignal
  ): Promise<CodexRateLimitAccountsState> {
    const account = this['selection'].requireAccount(accountId)
    if (!isCodexAccessTokenAccount(account) || account.managedHomeRuntime === 'wsl') {
      throw new CodexAccessTokenError('failed')
    }
    const { managedHomes, selection } = this['registration']['dependencies']
    const checked: CheckedLogin = { login: null }
    const applied: AppliedReplacement = {}
    const row = (): CodexManagedAccount | undefined =>
      this['store'].getSettings().codexManagedAccounts.find((entry) => entry.id === accountId)
    const registration = this.tokenRegistration(account.email, signal, checked, {
      managedHomes: withMethods(managedHomes, {
        // Upstream reads the staged file again here; only the text that was checked may be saved.
        importAuthFromHome: async (_stagingHome, managedHomePath) => {
          const home = await this['managedHomePaths'].assert(managedHomePath, accountId)
          await applyCodexLogin(home, checked.login!, (login) => {
            applied.login = login
          })
        }
      }),
      selection: withMethods(selection, {
        saveSettings: (patch) => {
          const before = row()
          try {
            selection.saveSettings(patch)
          } finally {
            applied.row = { before, wrote: row() }
          }
        }
      })
    })
    try {
      return await registration.reauthenticate(accountId, undefined, async (stagingHome) => {
        checked.login = await logInWithCodexAccessToken(stagingHome, token, signal)
      })
    } catch (error) {
      await this.undoReplacement(account, applied)
      throw error
    }
  }

  /**
   * Undoes what a failed replacement wrote. Throws `overtaken` when another writer changed the
   * account since, which stays, and `unrestored` when undoing fails.
   */
  private async undoReplacement(
    account: CodexManagedAccount,
    { login, row }: AppliedReplacement
  ): Promise<void> {
    if (!login) {
      return
    }
    let failed = false
    let overtaken = false
    let changed = false
    const step = async (run: () => Promise<void> | void): Promise<void> => {
      try {
        await run()
      } catch (error) {
        failed = true
        console.warn('[codex-accounts] Failed to undo a token replacement:', error)
      }
    }
    await step(async () => {
      const home = await this['managedHomePaths'].assert(account.managedHomePath, account.id)
      const outcome = await replaceCodexAuth(home, () => undoCodexLogin(home, login))
      overtaken = outcome === 'overtaken'
      changed = outcome !== 'unchanged'
    })
    await step(() => {
      const rows = this['store'].getSettings().codexManagedAccounts
      const current = rows.find((entry) => entry.id === account.id)
      if (!row?.before || isDeepStrictEqual(current, row.before)) {
        return
      }
      if (!isDeepStrictEqual(current, row.wrote)) {
        overtaken = true
        return
      }
      const { before } = row
      changed = true
      this['selection'].saveSettings({
        codexManagedAccounts: rows.map((entry) => (entry.id === account.id ? before : entry))
      })
    })
    if (changed) {
      await step(() => {
        this['runtimeHome'].clearLastWrittenAuthJson(account.id)
        this['runtimeHome'].syncForCurrentSelection(getCodexSelectionTargetForAccount(account))
      })
      // Running Codex sessions may have loaded the new token already.
      await step(() =>
        this['registration']['dependencies'].onAccountReauthenticated?.({
          accountId: account.id,
          codexHome: account.managedHomePath
        })
      )
    }
    if (failed || overtaken) {
      throw new CodexAccessTokenError(failed ? 'unrestored' : 'overtaken')
    }
  }

  /** Codex saves no email with a token, so the account goes by the name it was given. */
  private tokenRegistration(
    label: string,
    signal: AbortSignal,
    checked: CheckedLogin,
    overrides: Partial<CodexAccountRegistration['dependencies']> = {}
  ): CodexAccountRegistration {
    return new CodexAccountRegistration({
      ...this['registration']['dependencies'],
      ...overrides,
      // Upstream saves the account right after this, so it is the last point a cancel can stop it.
      readIdentityFromHome: async (home, accountId) => {
        const saved = await readSavedCodexLogin(
          await this['managedHomePaths'].assert(home, accountId)
        )
        assertNotCancelled(signal)
        if (saved === null || saved !== checked.login) {
          throw new CodexAccessTokenError('failed')
        }
        return {
          email: label,
          providerAccountId: null,
          workspaceLabel: null,
          workspaceAccountId: null,
          savedCredentialKind: CODEX_ACCESS_TOKEN_KIND
        }
      }
    })
  }
}

/** `target` with some methods replaced; the rest still run on `target` itself. */
function withMethods<T extends object>(target: T, methods: Partial<T>): T {
  return new Proxy(target, {
    get: (_, key) => {
      if (key in methods) {
        return Reflect.get(methods, key)
      }
      const value: unknown = Reflect.get(target, key)
      return typeof value === 'function' ? value.bind(target) : value
    }
  })
}

function assertNotCancelled(signal: AbortSignal): void {
  if (signal.aborted) {
    throw new CodexAccessTokenError('cancelled')
  }
}
