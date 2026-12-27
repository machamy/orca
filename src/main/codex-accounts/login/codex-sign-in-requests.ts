import { AsyncLocalStorage } from 'node:async_hooks'
import { CODEX_LOGIN_CANCELLED_MESSAGE } from '#shared/agent-accounts/codex/codex-auth-errors'
import type { HostAccountMutationQueue } from '../../providers/accounts/host-account-mutation-queue'

type CancelLogin = () => boolean
type SignInRequest = {
  window: number | undefined
  /** Only `signing-in` can be cancelled through upstream; it has no handle before and none after. */
  stage: 'waiting' | 'signing-in' | 'signed-in'
  cancelled: boolean
  /** Holds the account queue for up to 15 minutes, so later account changes don't wait behind it. */
  deviceCode: boolean
  /** Set until upstream holds a handle: ends the request and keeps its sign-in from starting. */
  drop: () => void
}

const requestingWindow = new AsyncLocalStorage<number>()

/** Runs `handle` for a window, so the sign-ins it asks for are that window's to cancel. */
export function forSignInWindow<T>(windowId: number, handle: () => T): T {
  return requestingWindow.run(windowId, handle)
}

/** Fork: lets a window cancel its own sign-ins from the moment it asks, also behind another account change. */
export class CodexSignInRequests {
  private readonly requests = new Set<SignInRequest>()
  private arriving: SignInRequest | null = null
  private running: SignInRequest | null = null

  constructor(
    queue: Pick<HostAccountMutationQueue, 'person'>,
    private readonly login: {
      setCancel: (cancel: CancelLogin | null) => void
      cancel: CancelLogin
    }
  ) {
    const person = queue.person.bind(queue)
    queue.person = (change, kind) => {
      const request = this.arriving
      this.arriving = null
      return person(request ? () => this.start(request, change) : change, kind)
    }
    const { setCancel } = login
    login.setCancel = (cancel) => {
      setCancel(cancel)
      if (this.running) {
        this.running.stage = cancel ? 'signing-in' : 'signed-in'
        if (this.running.cancelled) {
          cancel?.()
        }
      }
    }
  }

  /** `request` must reach the account queue before it first waits. */
  async track<T>(
    request: () => Promise<T>,
    { signal, deviceCode = false }: { signal?: AbortSignal; deviceCode?: boolean } = {}
  ): Promise<T> {
    this.dropWaitingDeviceCodes()
    const dropped = Promise.withResolvers<never>()
    const entry: SignInRequest = {
      window: requestingWindow.getStore(),
      stage: 'waiting',
      cancelled: false,
      deviceCode,
      drop: () => {
        entry.cancelled = true
        dropped.reject(new Error(CODEX_LOGIN_CANCELLED_MESSAGE))
      }
    }
    const dropUnlessStarted = (): void => {
      if (entry.stage === 'waiting') {
        entry.drop()
      }
    }
    signal?.addEventListener('abort', dropUnlessStarted, { once: true })
    this.requests.add(entry)
    this.arriving = entry
    const done = request().finally(() => this.requests.delete(entry))
    this.arriving = null
    if (signal?.aborted) {
      dropUnlessStarted()
    }
    try {
      return await Promise.race([done, dropped.promise])
    } finally {
      signal?.removeEventListener('abort', dropUnlessStarted)
    }
  }

  /** Cancels the sign-ins of the window that asks; another window's go on. */
  cancel(): boolean {
    const window = requestingWindow.getStore()
    let cancelled = false
    for (const request of this.requests) {
      if (request.window !== window || request.cancelled) {
        continue
      }
      if (request.stage === 'waiting') {
        request.drop()
        cancelled = true
      } else if (request.stage === 'signing-in') {
        cancelled = this.login.cancel() || cancelled
      }
    }
    return cancelled
  }

  /** A later account change replaces a device code still waiting its turn, as upstream does with a running sign-in. */
  dropWaitingDeviceCodes(): void {
    this.dropWaiting((request) => request.deviceCode)
  }

  /** For quitting: ends the running sign-in and lets no waiting one start. */
  stopAll(): void {
    this.dropWaiting(() => true)
    this.login.cancel()
  }

  private dropWaiting(which: (request: SignInRequest) => boolean): void {
    for (const request of this.requests) {
      if (request.stage === 'waiting' && !request.cancelled && which(request)) {
        request.drop()
      }
    }
  }

  private async start<T>(request: SignInRequest, change: () => Promise<T>): Promise<T> {
    if (request.cancelled) {
      throw new Error(CODEX_LOGIN_CANCELLED_MESSAGE)
    }
    this.running = request
    try {
      return await change()
    } finally {
      this.running = null
    }
  }
}
