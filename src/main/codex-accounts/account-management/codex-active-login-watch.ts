import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { RateLimitService } from '../../rate-limits/service/rate-limit-service'
import type { Store } from '../../persistence/loading-store/store'
import { storedCredentialState } from '../credentials/managed-codex-auth-readiness'
import { findCodexAccount, normalizeCodexRuntimeSelection } from './runtime-selection'

/** Fork: rereads usage, which carries the sign-in warning, when the active account's login file lost
 *  or regained its login outside Orca. */
export class CodexActiveLoginWatch {
  private last: { accountId: string; signedIn: boolean } | null = null

  constructor(
    private readonly store: Pick<Store, 'getSettings'>,
    private readonly rateLimits: Pick<RateLimitService, 'refreshCodexForTarget' | 'getState'>
  ) {}

  async check(): Promise<void> {
    const settings = this.store.getSettings()
    const { host } = normalizeCodexRuntimeSelection(settings)
    const account = findCodexAccount(settings.codexManagedAccounts, host)
    if (!account || account.managedHomeRuntime === 'wsl') {
      this.last = null
      return
    }
    const login = await readFile(join(account.managedHomePath, 'auth.json'), 'utf8').catch(() => '')
    const signedIn = storedCredentialState(login) === 'present'
    const before = this.last?.accountId === account.id ? this.last.signedIn : true
    this.last = { accountId: account.id, signedIn }
    if (signedIn !== before) {
      void this.refreshUsage().catch((error) =>
        console.warn('[codex-accounts] Could not refresh usage:', error)
      )
    }
  }

  private async refreshUsage(): Promise<void> {
    const { codexTarget } = await this.rateLimits.getState()
    if (codexTarget.runtime === 'host') {
      await this.rateLimits.refreshCodexForTarget(codexTarget)
    }
  }
}
