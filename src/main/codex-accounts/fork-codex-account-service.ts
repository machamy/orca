import { rm } from 'node:fs/promises'
import { join } from 'node:path'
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
import { CodexAccountRegistration } from './account-management/codex-account-registration'
import { getCodexSelectionTargetForAccount } from './account-management/runtime-selection'
import {
  CodexAccessTokenError,
  holdsCodexAccessToken,
  logInWithCodexAccessToken
} from './login/codex-access-token-login'
import {
  readSavedCodexLogin,
  restoreSavedCodexLogin,
  type SavedCodexLogin
} from './login/codex-saved-login-file'
import { CodexAccountService } from './service'

// Brackets below reach upstream's private members; renaming one there still fails the type check here.

/** Fork: upstream's account service plus accounts that run on a pasted Codex access token. */
export class ForkCodexAccountService extends CodexAccountService {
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

  override async reauthenticateAccount(
    ...args: Parameters<CodexAccountService['reauthenticateAccount']>
  ): Promise<CodexRateLimitAccountsState> {
    this.assertHasSignIn(args[0])
    return super.reauthenticateAccount(...args)
  }

  override async signInWithDeviceCode(
    ...args: Parameters<CodexAccountService['signInWithDeviceCode']>
  ): Promise<CodexRateLimitAccountsState> {
    this.assertHasSignIn(args[1])
    return super.signInWithDeviceCode(...args)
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
    try {
      return await this.tokenRegistration(label, signal).add({ runtime: 'host' }, async (home) => {
        accountHome = home
        await logInWithCodexAccessToken(home, token, signal)
      })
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
    let before: { login: SavedCodexLogin } | undefined
    try {
      return await this.tokenRegistration(account.email, signal).reauthenticate(
        accountId,
        undefined,
        async (stagingHome) => {
          await logInWithCodexAccessToken(stagingHome, token, signal)
          before = { login: await readSavedCodexLogin(account.managedHomePath) }
        }
      )
    } catch (error) {
      if (before) {
        await this.restoreAccount(account, before.login)
      }
      throw error
    }
  }

  /** Undoes a replacement that failed after it began; throws `unrestored` when any part of that fails. */
  private async restoreAccount(
    account: CodexManagedAccount,
    login: SavedCodexLogin
  ): Promise<void> {
    let changed = false
    let restored = true
    const step = async (run: () => Promise<void> | void): Promise<void> => {
      try {
        await run()
      } catch (error) {
        restored = false
        console.warn('[codex-accounts] Failed to undo a token replacement:', error)
      }
    }
    await step(async () => {
      const home = await this['managedHomePaths'].assert(account.managedHomePath, account.id)
      changed = await restoreSavedCodexLogin(home, login)
    })
    await step(() => {
      const rows = this['store'].getSettings().codexManagedAccounts
      if (rows.some((row) => row.id === account.id && row.updatedAt !== account.updatedAt)) {
        changed = true
        this['selection'].saveSettings({
          codexManagedAccounts: rows.map((row) => (row.id === account.id ? account : row))
        })
      }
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
    if (!restored) {
      throw new CodexAccessTokenError('unrestored')
    }
  }

  /** Codex saves no email with a token, so the account goes by the name it was given. */
  private tokenRegistration(label: string, signal: AbortSignal): CodexAccountRegistration {
    return new CodexAccountRegistration({
      ...this['registration']['dependencies'],
      // Upstream saves the account right after this, so it is the last point a cancel can stop it.
      readIdentityFromHome: async (home, accountId) => {
        const held = await holdsCodexAccessToken(
          await this['managedHomePaths'].assert(home, accountId)
        )
        assertNotCancelled(signal)
        if (!held) {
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

function assertNotCancelled(signal: AbortSignal): void {
  if (signal.aborted) {
    throw new CodexAccessTokenError('cancelled')
  }
}
