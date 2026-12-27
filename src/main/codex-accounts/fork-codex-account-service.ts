import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import {
  CODEX_ACCESS_TOKEN_KIND,
  isAcceptableCodexAccessToken,
  isCodexAccessTokenAccount,
  MAX_CODEX_ACCESS_TOKEN_LABEL_LENGTH,
  type CodexAccessTokenRequest,
  type CodexAccessTokenResult
} from '#shared/agent-accounts/codex/codex-access-token'
import type { CodexRateLimitAccountsState } from '#shared/agent-accounts/managed-account-types'
import { CodexAccountRegistration } from './account-management/codex-account-registration'
import {
  CodexAccessTokenError,
  holdsCodexAccessToken,
  logInWithCodexAccessToken
} from './login/codex-access-token-login'
import { CodexAccountService } from './service'

/** Fork: upstream's account service plus accounts that run on a pasted Codex access token. */
export class ForkCodexAccountService extends CodexAccountService {
  /** Adds an account on this device from a pasted token, or replaces `accountId`'s token. */
  async saveAccessToken(request: CodexAccessTokenRequest): Promise<CodexAccessTokenResult> {
    const token = request.token.trim()
    const label = request.label.trim()
    if (!isAcceptableCodexAccessToken(token)) {
      return { ok: false, failure: 'malformed' }
    }
    if (!label || label.length > MAX_CODEX_ACCESS_TOKEN_LABEL_LENGTH) {
      return { ok: false, failure: 'failed' }
    }
    const cancel = new AbortController()
    this['supersedePendingLogin'](true)
    this.cancelWith(cancel)
    try {
      const state = await this['serializeMutation'](async () => {
        this.cancelWith(cancel)
        try {
          return await (request.accountId
            ? this.replaceToken(request.accountId, token, cancel.signal)
            : this.addToken(label, token, cancel.signal))
        } finally {
          // Inside the queue, so it can't clear the cancel of the sign-in that runs next.
          this['signIn'].setCancel(null)
        }
      })
      return { ok: true, state }
    } catch (error) {
      if (error instanceof CodexAccessTokenError) {
        return { ok: false, failure: error.failure }
      }
      throw error
    }
  }

  private cancelWith(cancel: AbortController): void {
    // Brackets reach upstream's private members; renaming one there still fails the type check here.
    this['signIn'].setCancel(() => {
      cancel.abort()
      return true
    })
  }

  private async addToken(
    label: string,
    token: string,
    signal: AbortSignal
  ): Promise<CodexRateLimitAccountsState> {
    let accountHome: string | undefined
    try {
      return await this.tokenRegistration(label).add({ runtime: 'host' }, async (home) => {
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
    return this.tokenRegistration(account.email).reauthenticate(accountId, undefined, (home) =>
      logInWithCodexAccessToken(home, token, signal)
    )
  }

  /** Codex saves no email with a token, so the account goes by the name it was given. */
  private tokenRegistration(label: string): CodexAccountRegistration {
    return new CodexAccountRegistration({
      ...this['registration']['dependencies'],
      readIdentityFromHome: async (home, accountId) => {
        if (
          !(await holdsCodexAccessToken(await this['managedHomePaths'].assert(home, accountId)))
        ) {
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
