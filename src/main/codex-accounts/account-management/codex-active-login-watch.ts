import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { CodexManagedAccount } from '#shared/agent-accounts/managed-account-types'
import { isDefinitiveAbsence } from '#shared/errors/definitive-filesystem-absence'
import type { RateLimitService } from '../../rate-limits/service/rate-limit-service'
import type { Store } from '../../persistence/loading-store/store'
import { storedCredentialState } from '../credentials/managed-codex-auth-readiness'
import type { CodexManagedHomePath } from '../managed-homes/codex-managed-home-path'
import { findCodexAccount, normalizeCodexRuntimeSelection } from './runtime-selection'

/** Fork: rereads usage, which carries the sign-in warning, when the active account's login file lost
 *  or regained its login outside Orca. */
export class CodexActiveLoginWatch {
  private last: { accountId: string; signedIn: boolean } | null = null
  private newestCheck = 0

  constructor(
    private readonly store: Pick<Store, 'getSettings'>,
    private readonly rateLimits: Pick<RateLimitService, 'refreshCodexForTarget' | 'getState'>,
    private readonly homes: Pick<CodexManagedHomePath, 'readHostOwnership'>
  ) {}

  async check(): Promise<void> {
    const check = ++this.newestCheck
    const account = this.activeAccount()
    if (!account) {
      this.last = null
      return
    }
    const signedIn = await this.readSignedIn(account)
    const current = this.activeAccount()
    if (
      signedIn === null ||
      check !== this.newestCheck ||
      current?.id !== account.id ||
      current.managedHomePath !== account.managedHomePath
    ) {
      return
    }
    const before = this.last?.accountId === account.id ? this.last.signedIn : true
    this.last = { accountId: account.id, signedIn }
    if (signedIn !== before) {
      void this.refreshUsage().catch((error) =>
        console.warn('[codex-accounts] Could not refresh usage:', error)
      )
    }
  }

  private activeAccount(): CodexManagedAccount | null {
    const settings = this.store.getSettings()
    const { host } = normalizeCodexRuntimeSelection(settings)
    const account = findCodexAccount(settings.codexManagedAccounts, host)
    return account && account.managedHomeRuntime !== 'wsl' ? account : null
  }

  /** null when the folder isn't provably this account's, or its login file can't be read now. */
  private async readSignedIn(account: CodexManagedAccount): Promise<boolean | null> {
    try {
      const home = await this.homes.readHostOwnership(account.managedHomePath, account.id)
      if (!home) {
        return null
      }
      return storedCredentialState(await readFile(join(home, 'auth.json'), 'utf8')) === 'present'
    } catch (error) {
      return isDefinitiveAbsence(error) ? false : null
    }
  }

  private async refreshUsage(): Promise<void> {
    const { codexTarget } = await this.rateLimits.getState()
    if (codexTarget.runtime === 'host') {
      await this.rateLimits.refreshCodexForTarget(codexTarget)
    }
  }
}
