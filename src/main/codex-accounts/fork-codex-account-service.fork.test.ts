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
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CODEX_TOKEN_ACCOUNT_SIGN_IN_MESSAGE,
  type CodexAccessTokenRequest
} from '#shared/agent-accounts/codex/codex-access-token'
import { hasSwitchDestination } from '#shared/agent-accounts/switch-destination'
import type { Store } from '../persistence/loading-store/store'
import type { RateLimitService } from '../rate-limits/service/rate-limit-service'
import { isCodexHostAccountBlocked } from '../codex/history/resume/codex-resume-account-eligibility'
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
  const accounts = new ForkCodexAccountService(
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the fixture implements settings reads and writes.
    { ...store, parts: {} } as unknown as Store,
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the account service only refreshes usage here.
    {
      refreshForCodexAccountChange: async () => {},
      evictInactiveCodexCache: () => {}
    } as unknown as RateLimitService,
    service
  )
  const homes = (): string[] => readdirSync(join(a, '..', '..')).sort()
  const save = (request: CodexAccessTokenRequest, cancel = new AbortController()) =>
    accounts.saveAccessToken(request, cancel.signal)
  return { accounts, store, homes, desktop, save, runtimeHome: service }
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
const BROKEN_LOGINS = [
  ['no file', 'exit 0'],
  ['an empty file', writeLogin('')],
  ['a cut file', writeLogin('{"personal_access_token":"at-')],
  ['an empty token', writeLogin('{"personal_access_token":""}')],
  ['a mode alone', writeLogin('{"auth_mode":"personalAccessToken"}')],
  ['another credential', writeLogin('{"auth_mode":"agentIdentity","OPENAI_API_KEY":"sk-x"}')]
]

describe.skipIf(process.platform === 'win32')('Codex access token accounts', () => {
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
    const root = mkdtempSync(join(tmpdir(), 'fake-codex-gate-'))
    roots.push(root)
    const codex = fakeCodex(
      `touch '${root}/started'; while [ ! -e '${root}/go' ]; do sleep 0.02; done; save`
    )
    const { accounts, store, save } = await accountsFixture()
    const createHome = vi.spyOn(accounts['managedHomes'], 'create')
    const cancel = new AbortController()
    const first = save({ label: 'First', token: TOKEN })
    await vi.waitFor(() => expect(existsSync(join(root, 'started'))).toBe(true), 5_000)
    const second = save({ label: 'Second', token: NEW_TOKEN }, cancel)
    cancel.abort()
    writeFileSync(join(root, 'go'), '')

    expect(await first).toMatchObject({ ok: true })
    expect(await second).toEqual({ ok: false, failure: 'cancelled' })
    expect(store.getSettings().codexManagedAccounts.at(-1)!.email).toBe('First')
    expect(codex.calls().match(/args:/g)).toHaveLength(1)
    expect(createHome).toHaveBeenCalledTimes(1)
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

  it('refuses every sign-in to a token account, which would replace the token', async () => {
    const { accounts, held, id } = await tokenAccountFixture()
    const before = held()
    fakeCodex(writeLogin('{"OPENAI_API_KEY":"sk-another-login"}'))
    const refusal = CODEX_TOKEN_ACCOUNT_SIGN_IN_MESSAGE
    await expect(accounts.reauthenticateAccount(id)).rejects.toThrow(refusal)
    const channel = {
      signal: new AbortController().signal,
      onPrompt: () => {},
      nextCode: async () => ''
    }
    await expect(accounts.signInWithDeviceCode(channel, id)).rejects.toThrow(refusal)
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
