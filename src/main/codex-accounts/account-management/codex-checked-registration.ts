import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import type {
  CodexManagedAccount,
  CodexRateLimitAccountsState
} from '#shared/agent-accounts/managed-account-types'
import { replaceCodexAuth } from '../../codex/structured/launch/codex-auth-epoch'
import type { CodexAuthIdentity } from '../credentials/codex-auth-identity'
import {
  applyCodexLogin,
  readSavedCodexLogin,
  undoCodexLogin,
  type AppliedCodexLogin
} from '../login/codex-saved-login-file'
import { CodexAccountRegistration } from './codex-account-registration'
import { getCodexSelectionTargetForAccount } from './runtime-selection'

/** Why a checked sign-in was not kept. */
export type CodexRegistrationFailure = 'failed' | 'cancelled' | 'unrestored' | 'overtaken'

export type CodexCheckedSignIn = {
  signal: AbortSignal
  /** Signs in inside `home` and returns the auth.json text that proved good; only that text is saved. */
  logIn: (home: string) => Promise<string>
  /** Who the saved login belongs to. */
  identify: (home: string, accountId: string) => CodexAuthIdentity | Promise<CodexAuthIdentity>
  error: (failure: CodexRegistrationFailure) => Error
}

/** The login the CLI left, once it was checked. */
type CheckedLogin = { login: string | null }
/** What a replacement has written so far, so that only this is undone. */
type AppliedReplacement = {
  login?: AppliedCodexLogin
  row?: { before: CodexManagedAccount | undefined; wrote: CodexManagedAccount | undefined }
}

/** Fork: upstream's registration for sign-ins that check their login first and undo a replacement that fails later. */
export class CodexCheckedRegistration {
  private readonly dependencies: CodexAccountRegistration['dependencies']

  constructor(registration: CodexAccountRegistration) {
    this.dependencies = registration['dependencies']
  }

  /** Adds an account on this device. */
  async add(signIn: CodexCheckedSignIn): Promise<CodexRateLimitAccountsState> {
    let accountHome: string | undefined
    const checked: CheckedLogin = { login: null }
    try {
      return await this.registration(signIn, checked).add({ runtime: 'host' }, async (home) => {
        accountHome = home
        checked.login = await signIn.logIn(home)
      })
    } catch (error) {
      // Upstream keeps a home it couldn't read; the login in it must still go.
      if (accountHome) {
        await rm(join(accountHome, 'auth.json'), { force: true })
      }
      throw error
    }
  }

  /** Gives `account` a new login; until that is checked and saved, the old one stays. */
  async replace(
    account: CodexManagedAccount,
    signIn: CodexCheckedSignIn
  ): Promise<CodexRateLimitAccountsState> {
    const { managedHomes, managedHomePaths, selection } = this.dependencies
    const checked: CheckedLogin = { login: null }
    const applied: AppliedReplacement = {}
    const registration = this.registration(signIn, checked, {
      managedHomes: withMethods(managedHomes, {
        // Upstream reads the staged file again here; only the text that was checked may be saved.
        importAuthFromHome: async (_stagingHome, managedHomePath) => {
          const home = await managedHomePaths.assert(managedHomePath, account.id)
          await applyCodexLogin(home, checked.login!, (login) => {
            applied.login = login
          })
        }
      }),
      selection: withMethods(selection, {
        saveSettings: (patch) => {
          const before = this.row(account.id)
          try {
            selection.saveSettings(patch)
          } finally {
            applied.row = { before, wrote: this.row(account.id) }
          }
        }
      })
    })
    try {
      return await registration.reauthenticate(account.id, undefined, async (stagingHome) => {
        checked.login = await signIn.logIn(stagingHome)
      })
    } catch (error) {
      const left = await this.undo(account, applied)
      throw left ? signIn.error(left) : error
    }
  }

  /**
   * Undoes what a failed replacement wrote. Answers `overtaken` when another writer changed the
   * account since, which stays, and `unrestored` when undoing fails.
   */
  private async undo(
    account: CodexManagedAccount,
    { login, row }: AppliedReplacement
  ): Promise<'unrestored' | 'overtaken' | null> {
    if (!login) {
      return null
    }
    const { store, runtimeHome, managedHomePaths, selection, onAccountReauthenticated } =
      this.dependencies
    let failed = false
    let overtaken = false
    let changed = false
    const step = async (run: () => Promise<void> | void): Promise<void> => {
      try {
        await run()
      } catch (error) {
        failed = true
        console.warn('[codex-accounts] Failed to undo a replaced login:', error)
      }
    }
    await step(async () => {
      const home = await managedHomePaths.assert(account.managedHomePath, account.id)
      const outcome = await replaceCodexAuth(home, () => undoCodexLogin(home, login))
      overtaken = outcome === 'overtaken'
      changed = outcome !== 'unchanged'
    })
    await step(() => {
      const current = this.row(account.id)
      if (!row?.before || isDeepStrictEqual(current, row.before)) {
        return
      }
      if (!isDeepStrictEqual(current, row.wrote)) {
        overtaken = true
        return
      }
      const { before } = row
      changed = true
      selection.saveSettings({
        codexManagedAccounts: store
          .getSettings()
          .codexManagedAccounts.map((entry) => (entry.id === account.id ? before : entry))
      })
    })
    if (changed) {
      await step(() => {
        runtimeHome.clearLastWrittenAuthJson(account.id)
        runtimeHome.syncForCurrentSelection(getCodexSelectionTargetForAccount(account))
      })
      // Running Codex sessions may have loaded the new login already.
      await step(() =>
        onAccountReauthenticated?.({ accountId: account.id, codexHome: account.managedHomePath })
      )
    }
    return failed ? 'unrestored' : overtaken ? 'overtaken' : null
  }

  private row(accountId: string): CodexManagedAccount | undefined {
    return this.dependencies.store
      .getSettings()
      .codexManagedAccounts.find((entry) => entry.id === accountId)
  }

  private registration(
    { signal, identify, error }: CodexCheckedSignIn,
    checked: CheckedLogin,
    overrides: Partial<CodexAccountRegistration['dependencies']> = {}
  ): CodexAccountRegistration {
    return new CodexAccountRegistration({
      ...this.dependencies,
      ...overrides,
      // Upstream saves the account right after this, so it is the last point a cancel can stop it.
      readIdentityFromHome: async (managedHomePath, accountId) => {
        const home = await this.dependencies.managedHomePaths.assert(managedHomePath, accountId)
        const identity = await identify(home, accountId)
        const saved = await readSavedCodexLogin(home)
        if (signal.aborted) {
          throw error('cancelled')
        }
        if (saved === null || saved !== checked.login) {
          throw error('failed')
        }
        return identity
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
