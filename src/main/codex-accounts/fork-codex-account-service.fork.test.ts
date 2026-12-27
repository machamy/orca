import {
  chmodSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { IpcMainInvokeEvent } from 'electron'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CODEX_TOKEN_ACCOUNT_SIGN_IN_MESSAGE,
  type CodexAccessTokenRequest
} from '#shared/agent-accounts/codex/codex-access-token'
import { hasSwitchDestination } from '#shared/agent-accounts/switch-destination'
import { CODEX_LOGIN_CANCELLED_MESSAGE } from '#shared/agent-accounts/codex/codex-auth-errors'
import type { IpcHandleListener } from '../ipc/lazy-ipc-group'
import type { Store } from '../persistence/loading-store/store'
import type { RateLimitService } from '../rate-limits/service/rate-limit-service'
import { isCodexHostAccountBlocked } from '../codex/history/resume/codex-resume-account-eligibility'
import { CodexAccountRegistration } from './account-management/codex-account-registration'
import { classifyCodexAccessTokenOutput } from './login/codex-access-token-login'
import { aId, fixture, target } from './runtime-home/routing/named-codex-launch-home.test-fixture'

const cli = vi.hoisted(() => ({ path: '' }))
vi.mock('../codex-cli/command', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  resolveCodexCommandAsync: async () => cli.path
}))

const TOKEN = 'at-fork-test-token-0001'
const NEW_TOKEN = 'at-fork-test-token-0002'
const roots: string[] = []
afterEach(() => {
  delete process.env.CODEX_ACCESS_TOKEN
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }))
})

/** Stands in for the Codex CLI: records how it was called, then saves or refuses the token it reads. */
function fakeCodex(ending: string): { calls: () => string } {
  const root = mkdtempSync(join(tmpdir(), 'fake-codex-'))
  roots.push(root)
  cli.path = join(root, 'codex')
  writeFileSync(
    cli.path,
    `#!/bin/sh\n{ echo "args: $*"; env; } >> '${root}/calls'\nread -r token\n` +
      `save() { printf '{"OPENAI_API_KEY":null,"personal_access_token":"%s"}' "$token" > "$CODEX_HOME/auth.json"; }\n${ending}\n`
  )
  chmodSync(cli.path, 0o755)
  return { calls: () => readFileSync(join(root, 'calls'), 'utf8') }
}

async function accountsFixture() {
  const { store, service, a, desktop } = await fixture(false)
  const { ForkCodexAccountService } = await import('./fork-codex-account-service')
  /** The settings a crash would leave. */
  const disk = { settings: store.getSettings(), full: false }
  const flushPendingOrThrowAsync = async (): Promise<void> => {
    if (disk.full) {
      throw new Error('disk full')
    }
    disk.settings = store.getSettings()
  }
  const refreshCodexForTarget = vi.fn(async () => {})
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the account service only refreshes usage here.
  const rateLimits = {
    getState: async () => ({ codexTarget: { runtime: 'host' } }),
    refreshCodexForTarget,
    refreshForCodexAccountChange: async () => {},
    evictInactiveCodexCache: () => {}
  } as unknown as RateLimitService
  const accounts = new ForkCodexAccountService(
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the fixture implements settings reads and writes.
    { ...store, parts: {}, flushPendingOrThrowAsync } as unknown as Store,
    rateLimits,
    service
  )
  const homes = (): string[] => readdirSync(join(a, '..', '..')).sort()
  const save = (request: CodexAccessTokenRequest, cancel = new AbortController()) =>
    accounts.saveAccessToken(request, cancel.signal)
  return {
    accounts,
    store,
    homes,
    desktop,
    save,
    runtimeHome: service,
    home: a,
    disk,
    rateLimits,
    refreshCodexForTarget
  }
}

/** A saved token account and what its files and settings hold now. */
async function tokenAccountFixture() {
  fakeCodex('save')
  const { accounts, store, save, runtimeHome } = await accountsFixture()
  await save({ label: 'Team token', token: TOKEN })
  const { id, managedHomePath } = store.getSettings().codexManagedAccounts.at(-1)!
  const held = () => ({
    login: readFileSync(join(managedHomePath, 'auth.json'), 'utf8'),
    settings: store.getSettings()
  })
  const replacement = { label: 'Team token', token: NEW_TOKEN, accountId: id }
  return { accounts, store, save, runtimeHome, id, managedHomePath, held, replacement }
}

const writeLogin = (text: string): string => `printf '%s' '${text}' > "$CODEX_HOME/auth.json"`
const JWT = 'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJvbGRlciJ9.c2lnbmF0dXJl'
const BROKEN_LOGINS = [
  ['no file', 'exit 0'],
  ['an empty file', writeLogin('')],
  ['a cut file', writeLogin('{"personal_access_token":"at-')],
  ['an empty token', writeLogin('{"personal_access_token":""}')],
  ['a mode alone', writeLogin('{"auth_mode":"personalAccessToken"}')],
  ['another credential', writeLogin('{"auth_mode":"agentIdentity","OPENAI_API_KEY":"sk-x"}')],
  ['a one-letter token', writeLogin('{"personal_access_token":"x"}')],
  ['another token', writeLogin('{"personal_access_token":"at-fork-test-token-9999"}')],
  [
    'an unknown identity',
    writeLogin('{"auth_mode":"agentIdentity","agent_identity":{"unknown":1}}')
  ]
]
const BROKEN_JWT_LOGINS = [
  ['another JWT', writeLogin(`{"auth_mode":"agentIdentity","agent_identity":"${JWT}x"}`)],
  [
    'an unknown identity',
    writeLogin('{"auth_mode":"agentIdentity","agent_identity":{"unknown":1}}')
  ],
  ['it as a personal token', writeLogin(`{"personal_access_token":"${JWT}"}`)]
]
/** A CLI that waits for `release` before it saves the token. */
function heldCodex() {
  const root = mkdtempSync(join(tmpdir(), 'fake-codex-gate-'))
  roots.push(root)
  // A test that fails first never releases it, and nothing else would end it once the test run is gone.
  const codex = fakeCodex(
    `touch '${root}/started'; n=0; while [ ! -e '${root}/go' ]; do ` +
      `[ -d '${root}' ] && [ $((n += 1)) -lt 1000 ] || exit 1; sleep 0.02; done; save`
  )
  return {
    ...codex,
    started: () => vi.waitFor(() => expect(existsSync(join(root, 'started'))).toBe(true), 5_000),
    release: () => writeFileSync(join(root, 'go'), '')
  }
}

type Accounts = Awaited<ReturnType<typeof accountsFixture>>['accounts']
const deviceChannel = (signal = new AbortController().signal) => ({
  signal,
  onPrompt: () => {},
  nextCode: async () => ''
})

describe.skipIf(process.platform === 'win32')('Codex access token accounts', () => {
  it('has an added, replaced or removed account on disk before the change settles', async () => {
    fakeCodex('save')
    const { accounts, store, save, disk } = await accountsFixture()
    const saved = () => disk.settings.codexManagedAccounts
    const current = () => store.getSettings().codexManagedAccounts

    await save({ label: 'Team token', token: TOKEN })
    const { id } = current().at(-1)!
    expect(saved().at(-1)?.id).toBe(id)
    const { managedHomePath } = current()[0]
    await accounts.addAccountFromHome(managedHomePath)
    expect(saved()).toEqual(current())
    await save({ label: 'Team token', token: NEW_TOKEN, accountId: id })
    expect(saved()).toEqual(current())
    const before = disk.settings
    await accounts.selectAccount(id)
    expect(disk.settings).toBe(before)
    await accounts.removeAccount(id)
    expect(saved().some((account) => account.id === id)).toBe(false)

    disk.full = true
    expect(await save({ label: 'Another', token: TOKEN })).toMatchObject({ ok: true })
  })

  it('rereads usage once when the active account lost its login outside Orca, and once it is back', async () => {
    const { accounts, store, home, refreshCodexForTarget } = await accountsFixture()
    const authFile = join(home, 'auth.json')
    const login = readFileSync(authFile, 'utf8')
    await accounts.selectAccount(aId)
    const listTwice = async (): Promise<void> => {
      await accounts.listAccounts()
      await accounts.listAccounts()
      await Promise.resolve()
    }
    await listTwice()
    expect(refreshCodexForTarget).toHaveBeenCalledTimes(0)
    rmSync(authFile)
    await listTwice()
    expect(refreshCodexForTarget).toHaveBeenCalledTimes(1)
    writeFileSync(authFile, login)
    await listTwice()
    expect(refreshCodexForTarget).toHaveBeenCalledTimes(2)
    expect(store.getSettings().activeCodexManagedAccountIdsByRuntime?.host).toBe(aId)
  })

  it('ignores a login check that finishes after a newer one, and a folder that is not provably the account’s', async () => {
    const { store, home, refreshCodexForTarget, rateLimits } = await accountsFixture()
    store.updateSettings({ activeCodexManagedAccountIdsByRuntime: { host: aId, wsl: {} } })
    const { CodexActiveLoginWatch } = await import('./account-management/codex-active-login-watch')
    const signedOut = join(home, '..')
    const answers: ((home: string | null) => void)[] = []
    const watch = new CodexActiveLoginWatch(store, rateLimits, {
      readHostOwnership: () => new Promise((resolve) => answers.push(resolve))
    })
    const check = async (found: string | null): Promise<void> => {
      const checked = watch.check()
      answers.at(-1)!(found)
      await checked
    }
    await check(signedOut)
    expect(refreshCodexForTarget).toHaveBeenCalledTimes(1)

    const late = watch.check()
    const answerLate = answers.at(-1)!
    await check(home)
    expect(refreshCodexForTarget).toHaveBeenCalledTimes(2)
    answerLate(signedOut)
    await late
    expect(refreshCodexForTarget).toHaveBeenCalledTimes(2)
    await check(signedOut)
    await check(null)
    expect(refreshCodexForTarget).toHaveBeenCalledTimes(3)

    const switched = watch.check()
    store.updateSettings({ activeCodexManagedAccountIdsByRuntime: { host: null, wsl: {} } })
    answers.at(-1)!(home)
    await switched
    expect(refreshCodexForTarget).toHaveBeenCalledTimes(3)
  })

  it('hands the token to the CLI over stdin only and keeps it out of settings and the account list', async () => {
    process.env.CODEX_ACCESS_TOKEN = 'at-another-login'
    const codex = fakeCodex('save')
    const { accounts, store, desktop, save } = await accountsFixture()

    const added = await save({ label: 'Team token', token: ` ${TOKEN}\n` })

    expect(codex.calls()).toContain('args: login --with-access-token')
    expect(codex.calls()).not.toMatch(/fork-test-token|at-another-login/)
    expect(JSON.stringify([added, store.getSettings()])).not.toContain('fork-test-token')
    const row = store.getSettings().codexManagedAccounts.at(-1)
    expect(row).toMatchObject({ email: 'Team token', savedCredentialKind: 'access-token' })
    expect(readFileSync(join(row!.managedHomePath, 'auth.json'), 'utf8')).toContain(TOKEN)

    // A selected token account carries new chats; moving one chat to it needs a ChatGPT sign-in.
    const start = (targetAccount?: ReturnType<typeof target>) =>
      desktop.prepareCodexStructuredLaunch({ launchEnv: {}, targetAccount })
    await expect(start()).resolves.toBe(row!.managedHomePath)
    await expect(start(target(row!.id))).rejects.toMatchObject({
      reason: 'accountSwitchInProgress'
    })

    await accounts.removeAccount(row!.id)
    expect(existsSync(join(row!.managedHomePath, 'auth.json'))).toBe(false)
  })

  it.each([
    [
      'echo "personal access token metadata request failed with status 401" >&2; exit 1',
      'rejected'
    ],
    ['exit 0', 'failed'],
    ['save; echo "Login is restricted to workspace id(s) ws." >&2; exit 1', 'other-workspace']
  ])('leaves no half-made account when the CLI ends with `%s`', async (ending, failure) => {
    fakeCodex(ending)
    const { store, homes, save } = await accountsFixture()
    const before = { homes: homes(), rows: store.getSettings().codexManagedAccounts }

    expect(await save({ label: 'Team token', token: TOKEN })).toEqual({
      ok: false,
      failure
    })
    expect({ homes: homes(), rows: store.getSettings().codexManagedAccounts }).toEqual(before)
  })

  it.each(BROKEN_LOGINS)(
    'adds no account when the CLI succeeds but leaves %s',
    async (_, ending) => {
      fakeCodex(ending)
      const { store, homes, save } = await accountsFixture()
      const before = { homes: homes(), rows: store.getSettings().codexManagedAccounts }
      expect(await save({ label: 'Team token', token: TOKEN })).toEqual({
        ok: false,
        failure: 'failed'
      })
      expect({ homes: homes(), rows: store.getSettings().codexManagedAccounts }).toEqual(before)
    }
  )

  it('keeps a saved login private whatever mode the CLI gave it', async () => {
    fakeCodex('save; chmod 644 "$CODEX_HOME/auth.json"')
    const { store, save } = await accountsFixture()
    await save({ label: 'Team token', token: TOKEN })
    const { managedHomePath } = store.getSettings().codexManagedAccounts.at(-1)!
    expect(statSync(join(managedHomePath, 'auth.json')).mode & 0o777).toBe(0o600)
  })

  it('keeps the working token when its replacement is refused', async () => {
    const { save, held, replacement } = await tokenAccountFixture()
    const before = held()

    fakeCodex('save; echo "request failed with status 403" >&2; exit 1')
    expect(await save(replacement)).toEqual({ ok: false, failure: 'rejected' })
    expect(held()).toEqual(before)

    fakeCodex('save')
    expect(await save(replacement)).toMatchObject({ ok: true })
    expect(held().login).toContain(NEW_TOKEN)
  })

  it.each(BROKEN_LOGINS)(
    'keeps the working token when the CLI succeeds but leaves %s',
    async (_, ending) => {
      const { save, held, replacement } = await tokenAccountFixture()
      const before = held()
      fakeCodex(ending)
      expect(await save(replacement)).toEqual({ ok: false, failure: 'failed' })
      expect(held()).toEqual(before)
    }
  )

  it('takes the older JWT kind only as it was given', async () => {
    const { save, held, replacement } = await tokenAccountFixture()
    const before = held()
    for (const [, ending] of BROKEN_JWT_LOGINS) {
      fakeCodex(ending)
      expect(await save({ ...replacement, token: JWT })).toEqual({ ok: false, failure: 'failed' })
      expect(held()).toEqual(before)
    }
    const saved = `{"auth_mode":"agentIdentity","OPENAI_API_KEY":null,"agent_identity":"${JWT}"}`
    fakeCodex(writeLogin(saved))
    expect(await save({ ...replacement, token: JWT })).toMatchObject({ ok: true })
    expect(held().login).toBe(saved)
  })

  it('saves the text it checked even if the staged file changes afterwards', async () => {
    const { accounts, save, held, managedHomePath, replacement } = await tokenAccountFixture()
    const staged = join(managedHomePath, '.orca-reauth-login', 'auth.json')
    const paths = accounts['managedHomePaths']
    const assertHome = paths.assert.bind(paths)
    vi.spyOn(paths, 'assert').mockImplementation(async (...args) => {
      if (existsSync(staged)) {
        writeFileSync(staged, '{"personal_access_token":"x"}')
      }
      return assertHome(...args)
    })
    expect(await save(replacement)).toMatchObject({ ok: true })
    expect(held().login).toContain(NEW_TOKEN)
  })

  it('keeps a login another writer saves before a cancel or a failure is undone', async () => {
    const { accounts, runtimeHome, save, held, managedHomePath, replacement } =
      await tokenAccountFixture()
    const before = held()
    const other = '{"OPENAI_API_KEY":"sk-another-writer"}'
    const file = join(managedHomePath, 'auth.json')
    const cancel = new AbortController()
    const paths = accounts['managedHomePaths']
    const assertHome = paths.assert.bind(paths)
    const spy = vi.spyOn(paths, 'assert').mockImplementation(async (...args) => {
      if (readFileSync(file, 'utf8').includes(NEW_TOKEN)) {
        writeFileSync(file, other)
        cancel.abort()
      }
      return assertHome(...args)
    })
    expect(await save(replacement, cancel)).toEqual({ ok: false, failure: 'overtaken' })
    expect(held()).toEqual({ ...before, login: other })
    spy.mockRestore()

    writeFileSync(file, before.login)
    vi.spyOn(runtimeHome, 'syncForCurrentSelection').mockImplementationOnce(() => {
      writeFileSync(file, other)
      throw new Error('not synced')
    })
    expect(await save(replacement)).toEqual({ ok: false, failure: 'overtaken' })
    expect(held()).toEqual({ ...before, login: other })
  })

  it('keeps an account row another writer changes before a failure is undone', async () => {
    const { store, runtimeHome, save, held, id, replacement } = await tokenAccountFixture()
    const before = held()
    const renamed = () =>
      store
        .getSettings()
        .codexManagedAccounts.map((row) => (row.id === id ? { ...row, email: 'Renamed' } : row))
    vi.spyOn(runtimeHome, 'syncForCurrentSelection').mockImplementationOnce(() => {
      store.updateSettings({ codexManagedAccounts: renamed() })
      throw new Error('not synced')
    })
    expect(await save(replacement)).toEqual({ ok: false, failure: 'overtaken' })
    expect(held().login).toBe(before.login)
    expect(store.getSettings().codexManagedAccounts.at(-1)!.email).toBe('Renamed')
  })

  it('puts the token and its settings back when saving them fails', async () => {
    const { store, runtimeHome, save, held, replacement } = await tokenAccountFixture()
    const before = held()
    store.updateSettings.mockImplementationOnce(() => {
      throw new Error('settings not saved')
    })
    await expect(save(replacement)).rejects.toThrow('settings not saved')
    expect(held()).toEqual(before)

    const sync = vi.spyOn(runtimeHome, 'syncForCurrentSelection')
    sync.mockImplementationOnce(() => {
      throw new Error('not synced')
    })
    await expect(save(replacement)).rejects.toThrow('not synced')
    expect(held()).toEqual(before)
    expect(sync).toHaveBeenCalledTimes(2)
  })

  it('says so when the account could not be put back', async () => {
    const { runtimeHome, save, replacement } = await tokenAccountFixture()
    vi.spyOn(runtimeHome, 'syncForCurrentSelection').mockImplementation(() => {
      throw new Error('not synced')
    })
    expect(await save(replacement)).toEqual({ ok: false, failure: 'unrestored' })
  })

  it('skips a request cancelled while another one runs, and leaves that one alone', async () => {
    const codex = heldCodex()
    const { accounts, store, save } = await accountsFixture()
    const createHome = vi.spyOn(accounts['managedHomes'], 'create')
    const cancel = new AbortController()
    const first = save({ label: 'First', token: TOKEN })
    await codex.started()
    const second = save({ label: 'Second', token: NEW_TOKEN }, cancel)
    cancel.abort()
    codex.release()

    expect(await first).toMatchObject({ ok: true })
    expect(await second).toEqual({ ok: false, failure: 'cancelled' })
    expect(store.getSettings().codexManagedAccounts.at(-1)!.email).toBe('First')
    expect(codex.calls().match(/args:/g)).toHaveLength(1)
    expect(createHome).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['an added account', 'add', (accounts: Accounts) => accounts.addAccount()],
    [
      'a repeated sign-in',
      'reauthenticate',
      (accounts: Accounts) => accounts.reauthenticateAccount(aId)
    ],
    ['a device code', 'add', (accounts: Accounts) => accounts.signInWithDeviceCode(deviceChannel())]
  ] as const)('never starts %s cancelled behind a token', async (_, method, signIn) => {
    const codex = heldCodex()
    const { accounts, store, save } = await accountsFixture()
    const started = vi.spyOn(CodexAccountRegistration.prototype, method)
    const token = save({ label: 'First', token: TOKEN })
    await codex.started()
    const waiting = signIn(accounts)
    expect(accounts.cancelPendingLogin()).toBe(true)
    await expect(waiting).rejects.toThrow(CODEX_LOGIN_CANCELLED_MESSAGE)
    const gone = accounts.signInWithDeviceCode(deviceChannel(AbortSignal.abort()))
    await expect(gone).rejects.toThrow(CODEX_LOGIN_CANCELLED_MESSAGE)
    codex.release()

    expect(await token).toMatchObject({ ok: true })
    await vi.waitFor(() => expect(accounts.accountMutationIdle()).toBe(true))
    expect(started).not.toHaveBeenCalled()
    expect(store.getSettings().codexManagedAccounts.at(-1)!.email).toBe('First')
  })

  it("cancels only the asking window's sign-in, waiting or running", async () => {
    const codex = heldCodex()
    const { accounts, save } = await accountsFixture()
    const { forEachSignInWindow } = await import('../ipc/accounts/codex-sign-in-window')
    const handlers = new Map<string, IpcHandleListener>()
    const ipc = forEachSignInWindow({
      handle: (channel, listener) => void handlers.set(channel, listener)
    })
    ipc.handle('add', () => accounts.addAccount())
    ipc.handle('cancel', () => accounts.cancelPendingLogin())
    const call = (channel: string, id: number) => {
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the wrapper reads only the sender's id.
      const event = { sender: { id } } as unknown as IpcMainInvokeEvent
      return handlers.get(channel)!(event)
    }
    let finish = (): void => {}
    const stop = vi.fn(() => true)
    const add = vi.spyOn(accounts['registration'], 'add').mockImplementation(async () => {
      accounts['signIn'].setCancel(stop)
      await new Promise<void>((resolve) => (finish = resolve))
      accounts['signIn'].setCancel(null)
      return accounts.listAccounts()
    })
    const token = save({ label: 'First', token: TOKEN })
    await codex.started()
    const [first, second] = [call('add', 1), call('add', 2)]
    expect(call('cancel', 3)).toBe(false)
    codex.release()
    await token
    await vi.waitFor(() => expect(add).toHaveBeenCalledTimes(1))

    expect(call('cancel', 2)).toBe(true)
    await expect(second).rejects.toThrow(CODEX_LOGIN_CANCELLED_MESSAGE)
    expect(stop).not.toHaveBeenCalled()
    finish()
    await expect(first).resolves.toBeDefined()
    await vi.waitFor(() => expect(accounts.accountMutationIdle()).toBe(true))
    expect(add).toHaveBeenCalledTimes(1)
    expect(call('cancel', 1)).toBe(false)
  })

  it('opens no sign-in cancelled while its account folder is being made', async () => {
    const codex = fakeCodex('save')
    const { accounts, homes } = await accountsFixture()
    const before = homes()
    const managedHomes = accounts['managedHomes']
    const create = managedHomes.create.bind(managedHomes)
    vi.spyOn(managedHomes, 'create').mockImplementation(async (...args) => {
      expect(accounts.cancelPendingLogin()).toBe(true)
      return create(...args)
    })
    await expect(accounts.addAccount()).rejects.toThrow(CODEX_LOGIN_CANCELLED_MESSAGE)
    await vi.waitFor(() => expect(accounts.accountMutationIdle()).toBe(true))
    expect(codex.calls).toThrow()
    expect(homes()).toEqual(before)
  })

  it('still cancels a replacement whose token is already in the account folder', async () => {
    const { accounts, save, held, managedHomePath, replacement } = await tokenAccountFixture()
    const before = held()
    const cancel = new AbortController()
    const paths = accounts['managedHomePaths']
    const assertHome = paths.assert.bind(paths)
    vi.spyOn(paths, 'assert').mockImplementation(async (...args) => {
      if (readFileSync(join(managedHomePath, 'auth.json'), 'utf8').includes(NEW_TOKEN)) {
        cancel.abort()
      }
      return assertHome(...args)
    })
    expect(await save(replacement, cancel)).toEqual({ ok: false, failure: 'cancelled' })
    expect(held()).toEqual(before)
  })

  it('reports the token it saved when a cancel comes too late', async () => {
    const { accounts, runtimeHome, held, replacement } = await tokenAccountFixture()
    const cancel = new AbortController()
    const onSaving = vi.fn(() => expect(held().login).not.toContain(NEW_TOKEN))
    vi.spyOn(runtimeHome, 'syncForCurrentSelection').mockImplementationOnce(() => cancel.abort())
    const saved = await accounts.saveAccessToken(replacement, cancel.signal, onSaving)
    expect(saved).toMatchObject({ ok: true })
    expect(onSaving).toHaveReturnedTimes(1)
    expect(held().login).toContain(NEW_TOKEN)
  })

  it('refuses every sign-in to a token account, which would replace the token', async () => {
    const { accounts, held, id } = await tokenAccountFixture()
    const before = held()
    fakeCodex(writeLogin('{"OPENAI_API_KEY":"sk-another-login"}'))
    const refusal = CODEX_TOKEN_ACCOUNT_SIGN_IN_MESSAGE
    await expect(accounts.reauthenticateAccount(id)).rejects.toThrow(refusal)
    await expect(accounts.signInWithDeviceCode(deviceChannel(), id)).rejects.toThrow(refusal)
    expect(held()).toEqual(before)
  })

  it.each([TOKEN, 'at-another0token0pasted0by0mistake'])(
    'refuses `%s` as an account name',
    async (label) => {
      const codex = fakeCodex('save')
      const { save } = await accountsFixture()
      expect(await save({ label, token: TOKEN })).toEqual({ ok: false, failure: 'token-as-name' })
      expect(codex.calls).toThrow()
    }
  )

  it('never writes a token over an account that signs in through ChatGPT', async () => {
    fakeCodex('save')
    const { save } = await accountsFixture()
    expect(await save({ label: 'x', token: NEW_TOKEN, accountId: aId })).toEqual({
      ok: false,
      failure: 'failed'
    })
  })
})

it('is no automatic switching target, yet keeps its sessions once a person selects it', async () => {
  const { store } = await fixture(false)
  const [a, b] = store.getSettings().codexManagedAccounts
  const token = { ...b, savedCredentialKind: 'access-token' as const }
  expect(hasSwitchDestination([a, token], a.id, new Set())).toBe(false)
  const blocked = (paused: string[]) =>
    isCodexHostAccountBlocked({
      accountId: token.id,
      settings: { codexManagedAccounts: [a, token], pausedAccounts: { codex: paused } },
      observations: undefined,
      now: 1
    })
  expect([blocked([]), blocked([token.id])]).toEqual([false, true])
})

it.each([
  ["error: unexpected argument '--with-access-token' found", 'cli-too-old'],
  ['failed to decode agent identity JWT: invalid agent identity JWT format', 'cli-too-old'],
  ['Access token login is disabled. Use API key login instead.', 'login-disabled'],
  ['personal access token metadata request failed with status 503', 'unreachable'],
  ['failed to request personal access token metadata: error sending request', 'unreachable']
])('reads `%s` from the CLI as %s', (output, failure) => {
  expect(classifyCodexAccessTokenOutput(output, TOKEN)).toBe(failure)
})
