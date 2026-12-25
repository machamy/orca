import type {
  CodexManagedAccount,
  CodexRateLimitAccountsState
} from '../../../shared/agent-accounts/managed-account-types'
import { runCodexAccessTokenLogin } from '../login/codex-access-token-login'
import type { CodexAccountRegistration } from './codex-account-registration'
import type { HostAccountMutationQueue } from '../../providers/accounts/host-account-mutation-queue'

export type CodexAccessTokenAccountRequest = { label: string; accessToken: string }

const MAX_LABEL_LENGTH = 60
const MAX_TOKEN_LENGTH = 32_768

/** Fork: the label and token a ChatGPT workspace access-token account is added with. */
export function readCodexAccessTokenAccountRequest(
  request: CodexAccessTokenAccountRequest
): CodexAccessTokenAccountRequest {
  const label = typeof request?.label === 'string' ? request.label.trim() : ''
  if (!label || label.length > MAX_LABEL_LENGTH) {
    throw new Error(`Name the access token in 1 to ${MAX_LABEL_LENGTH} characters.`)
  }
  return { label, accessToken: readCodexAccessToken(request.accessToken) }
}

export function readCodexAccessToken(value: unknown): string {
  const accessToken = typeof value === 'string' ? value.trim() : ''
  // Never echo the value: it is a credential even when malformed.
  if (!accessToken || accessToken.length > MAX_TOKEN_LENGTH || /\s/.test(accessToken)) {
    throw new Error('That does not look like a Codex access token.')
  }
  return accessToken
}

/** Only a host access-token account can be signed in again with a new token. */
export function assertCodexAccessTokenAccount(account: CodexManagedAccount): void {
  if (account.loginKind !== 'access-token' || account.managedHomeRuntime === 'wsl') {
    throw new Error('That Codex account was not added with an access token.')
  }
}

/** Fork: adds and re-signs accounts through `codex login --with-access-token` in their own managed homes. */
export class CodexAccessTokenAccounts {
  constructor(
    private readonly registration: Pick<CodexAccountRegistration, 'add' | 'reauthenticate'>,
    private readonly mutations: Pick<HostAccountMutationQueue, 'person'>,
    private readonly logins: { cancelPendingLogin(): boolean }
  ) {}

  add(request: CodexAccessTokenAccountRequest): Promise<CodexRateLimitAccountsState> {
    const { label, accessToken } = readCodexAccessTokenAccountRequest(request)
    return this.queue(() =>
      this.registration.add(
        { runtime: 'host' },
        (home) => runCodexAccessTokenLogin(home, accessToken),
        label
      )
    )
  }

  /** A refused token leaves the account's working login in place. */
  reauthenticate(accountId: string, token: unknown): Promise<CodexRateLimitAccountsState> {
    const accessToken = readCodexAccessToken(token)
    return this.queue(() =>
      this.registration.reauthenticate(accountId, { viaAccessToken: true }, (home) =>
        runCodexAccessTokenLogin(home, accessToken)
      )
    )
  }

  // An abandoned browser login would hold the queue for minutes.
  private queue<T>(operation: () => Promise<T>): Promise<T> {
    this.logins.cancelPendingLogin()
    return this.mutations.person(operation)
  }
}
