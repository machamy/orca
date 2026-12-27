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
import { CODEX_LOGIN_CANCELLED_MESSAGE } from '#shared/agent-accounts/codex/codex-auth-errors'
import type {
  CodexDeviceCodePrompt,
  CodexDeviceCodeResult
} from '#shared/agent-accounts/codex/codex-device-code'
import type { HostAccountSignInChannel } from '#shared/agent-accounts/host-account-sign-in-types'
import type { CodexRateLimitAccountsState } from '#shared/agent-accounts/managed-account-types'
import { onHostShutdown } from '../host/host-shutdown-state'
import { CodexActiveLoginWatch } from './account-management/codex-active-login-watch'
import {
  CodexCheckedRegistration,
  type CodexCheckedSignIn
} from './account-management/codex-checked-registration'
import { readCodexAuthIdentity } from './credentials/codex-auth-identity'
import { compareCodexLogin } from './credentials/codex-login-comparison'
import { CodexAccessTokenError, logInWithCodexAccessToken } from './login/codex-access-token-login'
import { CodexDeviceCodeError, logInWithCodexDeviceCode } from './login/codex-device-code-login'
import { CodexSignInRequests } from './login/codex-sign-in-requests'
import { CodexAccountService } from './service'

// Brackets below reach upstream's private members; renaming one there still fails the type check here.

/** Fork: upstream's account service plus pasted access tokens, and device codes that keep the old login until the new one is saved. */
export class ForkCodexAccountService extends CodexAccountService {
  private readonly signInRequests = new CodexSignInRequests(this['mutations'], this['signIn'])
  private readonly checked = new CodexCheckedRegistration(this['registration'])
  private readonly activeLogin = new CodexActiveLoginWatch(
    this['store'],
    this['selection']['dependencies'].rateLimits,
    this['managedHomePaths']
  )
  private readonly quitting = this.stopSignInsOnQuit()

  override async listAccounts(): Promise<CodexRateLimitAccountsState> {
    const state = await super.listAccounts()
    await this.activeLogin.check()
    return state
  }

  /** Adds an account on this device from a pasted token, or replaces `accountId`'s token. */
  async saveAccessToken(
    request: CodexAccessTokenRequest,
    cancelled: AbortSignal,
    onSaving?: () => void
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
    const signal = AbortSignal.any([cancelled, this.quitting])
    const signInAs = (name: string): CodexCheckedSignIn => ({
      ...this.tokenSignIn(name, token, signal),
      onSaving
    })
    this.signInRequests.dropWaitingDeviceCodes()
    this['supersedePendingLogin'](true)
    try {
      const state = await this['serializeMutation'](async () => {
        if (signal.aborted) {
          throw new CodexAccessTokenError('cancelled')
        }
        return request.accountId
          ? this.replaceToken(request.accountId, signInAs)
          : this.checked.add(signInAs(label))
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

  override signInWithDeviceCode(
    channel: HostAccountSignInChannel,
    accountId?: string
  ): Promise<CodexRateLimitAccountsState> {
    return this.signInByDeviceCode(channel, accountId, {
      onPrompt: ({ url, userCode }) => channel.onPrompt({ url, userCode, needsCode: false })
    })
  }

  /**
   * The same sign-in for a window of this computer, which words the outcome itself. Unlike upstream's
   * sign-ins, it never gives an account's place to another ChatGPT account.
   */
  async signInWithDeviceCodeHere(
    accountId: string | undefined,
    signal: AbortSignal,
    on: { onPrompt: (prompt: CodexDeviceCodePrompt) => void; onSaving?: () => void }
  ): Promise<CodexDeviceCodeResult> {
    try {
      const state = await this.signInByDeviceCode({ signal }, accountId, {
        ...on,
        assertReplaces: (identity, account, savedLogin) => {
          const login = compareCodexLogin(identity, account, savedLogin)
          if (login !== 'same') {
            throw new CodexDeviceCodeError(login === 'other' ? 'other-account' : 'unclear-account')
          }
        }
      })
      return { ok: true, state }
    } catch (error) {
      if (error instanceof CodexDeviceCodeError) {
        return { ok: false, failure: error.failure }
      }
      if (error instanceof Error && error.message === CODEX_LOGIN_CANCELLED_MESSAGE) {
        return { ok: false, failure: signal.aborted ? 'cancelled' : 'superseded' }
      }
      throw error
    }
  }

  override removeAccount(
    ...args: Parameters<CodexAccountService['removeAccount']>
  ): Promise<CodexRateLimitAccountsState> {
    this.signInRequests.dropWaitingDeviceCodes()
    return super.removeAccount(...args)
  }

  override selectAccount(
    ...args: Parameters<CodexAccountService['selectAccount']>
  ): Promise<CodexRateLimitAccountsState> {
    this.signInRequests.dropWaitingDeviceCodes()
    return super.selectAccount(...args)
  }

  override selectAccountForTarget(
    ...args: Parameters<CodexAccountService['selectAccountForTarget']>
  ): Promise<CodexRateLimitAccountsState> {
    this.signInRequests.dropWaitingDeviceCodes()
    return super.selectAccountForTarget(...args)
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

  private async signInByDeviceCode(
    asked: Pick<HostAccountSignInChannel, 'signal'>,
    accountId: string | undefined,
    {
      onPrompt,
      ...saving
    }: { onPrompt: (prompt: CodexDeviceCodePrompt) => void } & Pick<
      CodexCheckedSignIn,
      'assertReplaces' | 'onSaving'
    >
  ): Promise<CodexRateLimitAccountsState> {
    this.assertHasSignIn(accountId)
    const signal = AbortSignal.any([asked.signal, this.quitting])
    const signIn: CodexCheckedSignIn = {
      ...saving,
      signal,
      logIn: (home) =>
        logInWithCodexDeviceCode(home, {
          signal,
          onPrompt,
          setCancel: (cancel) => this['signIn'].setCancel(cancel)
        }).finally(() => this['signIn'].setCancel(null)),
      identify: (login) => {
        const identity = readCodexAuthIdentity(login)
        if (!identity) {
          throw new CodexDeviceCodeError('failed')
        }
        return identity
      },
      error: (failure) =>
        failure === 'cancelled'
          ? new Error(CODEX_LOGIN_CANCELLED_MESSAGE)
          : new CodexDeviceCodeError(failure)
    }
    const start = async (): Promise<CodexRateLimitAccountsState> => {
      if (!accountId) {
        return this.checked.add(signIn)
      }
      const account = this['selection'].requireAccount(accountId)
      if (account.managedHomeRuntime === 'wsl') {
        throw new CodexDeviceCodeError('failed')
      }
      return this.checked.replace(account, signIn)
    }
    return this.signInRequests.track(
      () => {
        this['supersedePendingLogin'](true)
        return this['serializeMutation'](() =>
          this['signIn'].watch('device', { accountId }, start(), asked)
        )
      },
      { signal, deviceCode: true }
    )
  }

  /** Quitting would leave a CLI that waits for a person running without Orca. */
  private stopSignInsOnQuit(): AbortSignal {
    const quit = new AbortController()
    onHostShutdown(() => {
      quit.abort()
      this.signInRequests.stopAll()
    })
    return quit.signal
  }

  private tokenSignIn(label: string, token: string, signal: AbortSignal): CodexCheckedSignIn {
    return {
      signal,
      logIn: (home) => logInWithCodexAccessToken(home, token, signal),
      // Codex saves no email with a token, so the account goes by the name it was given.
      identify: () => ({
        email: label,
        providerAccountId: null,
        workspaceLabel: null,
        workspaceAccountId: null,
        savedCredentialKind: CODEX_ACCESS_TOKEN_KIND
      }),
      error: (failure) => new CodexAccessTokenError(failure)
    }
  }

  private async replaceToken(
    accountId: string,
    signInAs: (name: string) => CodexCheckedSignIn
  ): Promise<CodexRateLimitAccountsState> {
    const account = this['selection'].requireAccount(accountId)
    if (!isCodexAccessTokenAccount(account) || account.managedHomeRuntime === 'wsl') {
      throw new CodexAccessTokenError('failed')
    }
    return this.checked.replace(account, signInAs(account.email))
  }
}
