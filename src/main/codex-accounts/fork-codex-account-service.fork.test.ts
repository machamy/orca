import {
  chmodSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { hasSwitchDestination } from '../../shared/agent-accounts/switch-destination'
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
  return { accounts, store, homes, desktop }
}

describe.skipIf(process.platform === 'win32')('Codex access token accounts', () => {
  it('hands the token to the CLI over stdin only and keeps it out of settings and the account list', async () => {
    process.env.CODEX_ACCESS_TOKEN = 'at-another-login'
    const codex = fakeCodex('save')
    const { accounts, store, desktop } = await accountsFixture()

    const added = await accounts.saveAccessToken({ label: 'Team token', token: ` ${TOKEN}\n` })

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
    const { accounts, store, homes } = await accountsFixture()
    const before = { homes: homes(), rows: store.getSettings().codexManagedAccounts }

    expect(await accounts.saveAccessToken({ label: 'Team token', token: TOKEN })).toEqual({
      ok: false,
      failure
    })
    expect({ homes: homes(), rows: store.getSettings().codexManagedAccounts }).toEqual(before)
  })

  it('keeps the working token when its replacement is refused', async () => {
    fakeCodex('save')
    const { accounts, store } = await accountsFixture()
    await accounts.saveAccessToken({ label: 'Team token', token: TOKEN })
    const { id, managedHomePath } = store.getSettings().codexManagedAccounts.at(-1)!
    const savedToken = (): string => readFileSync(join(managedHomePath, 'auth.json'), 'utf8')
    const replacement = { label: 'Team token', token: NEW_TOKEN, accountId: id }

    fakeCodex('save; echo "request failed with status 403" >&2; exit 1')
    expect(await accounts.saveAccessToken(replacement)).toEqual({ ok: false, failure: 'rejected' })
    expect(savedToken()).toContain(TOKEN)

    fakeCodex('save')
    expect(await accounts.saveAccessToken(replacement)).toMatchObject({ ok: true })
    expect(savedToken()).toContain(NEW_TOKEN)
  })

  it('never writes a token over an account that signs in through ChatGPT', async () => {
    fakeCodex('save')
    const { accounts } = await accountsFixture()
    expect(
      await accounts.saveAccessToken({ label: 'x', token: NEW_TOKEN, accountId: aId })
    ).toEqual({ ok: false, failure: 'failed' })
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
