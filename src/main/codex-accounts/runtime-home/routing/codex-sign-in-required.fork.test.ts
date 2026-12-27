import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CODEX_ACCESS_TOKEN_KIND } from '#shared/agent-accounts/codex/codex-access-token'
import { trackTerminalSpawnDispatch } from '../../../agent-launch/agent-launch-not-started'
import type { Store } from '../../../persistence/loading-store/store'
import { resolveCodexHomeAfterManagedAuthReadiness } from '../../../pty/host-env/codex-home'
import { launchFailureWithoutEffectsCode } from '../../../runtime/rpc/methods/agent-launch/agent-launch-failure-code'
import { installFakeAppEnvironment } from '../../../../../config/scripts/test-runtime/environment/vitest-host-ports-setup'
import {
  createCodexAccountRecord,
  createCodexAuthJson,
  createManagedAuth,
  createStore,
  setupRuntimeHomeTest,
  teardownRuntimeHomeTest,
  testState
} from '../runtime-home-service-test-harness'
import { createSettings } from '../runtime-home-settings-test-fixtures'
import { CodexSignInRequiredError } from './codex-sign-in-required'

vi.mock('electron', () => ({ app: { getPath: () => testState.userDataDir } }))
vi.mock(import('node:os'), async (importOriginal) => ({
  ...(await importOriginal()),
  homedir: () => testState.fakeHomeDir
}))

beforeEach(() => {
  installFakeAppEnvironment({ getPath: () => testState.userDataDir })
  setupRuntimeHomeTest()
})
afterEach(() => {
  vi.restoreAllMocks()
  teardownRuntimeHomeTest()
})

const login = (): string => createCodexAuthJson('a@x.test', 'A', 'a')

/** One active account, and a Codex terminal launch that finds its home the way a spawn does. */
async function launchFixture() {
  const home = createManagedAuth(testState.userDataDir, 'A', login())
  const store = createStore(
    createSettings({
      codexShareHistoryAcrossAccounts: false,
      codexManagedAccounts: [createCodexAccountRecord('A', 'a@x.test', 'A', home)],
      activeCodexManagedAccountId: 'A',
      activeCodexManagedAccountIdsByRuntime: { host: 'A', wsl: {} }
    })
  )
  const { CodexRuntimeHomeService } = await import('../../runtime-home-service')
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the service reads and writes only settings here.
  const service = new CodexRuntimeHomeService(store as unknown as Store)
  const prepare = (unavailableManagedHomePath?: string) =>
    service.prepareForCodexLaunchAsync({ runtime: 'host' }, {}, { unavailableManagedHomePath })
  const launch = async () =>
    resolveCodexHomeAfterManagedAuthReadiness({
      selectedCodexHomePath: await prepare(),
      getSettings: store.getSettings,
      target: { runtime: 'host' },
      resolveCurrent: () => prepare(),
      resolveAfterUnavailable: prepare
    })
  const active = () => store.getSettings().activeCodexManagedAccountIdsByRuntime?.host
  return { home, authFile: join(home, 'auth.json'), launch, active }
}

it.each([
  ['is gone', (file: string) => rmSync(file)],
  ['is cut short', (file: string) => writeFileSync(file, '{"auth_mode":"chatgpt","tok')],
  ['holds no login', (file: string) => writeFileSync(file, '{"auth_mode":"chatgpt","tokens":null}')]
])(
  'stops every launch of an active account whose auth.json %s, and keeps it active',
  async (_, lose) => {
    const { home, authFile, launch, active } = await launchFixture()
    lose(authFile)
    // The second launch comes after the file has been gone for longer than any grace.
    await expect(launch()).rejects.toThrow('is signed out. Sign in to it again')
    await expect(launch()).rejects.toThrow('is signed out. Sign in to it again')
    expect(active()).toBe('A')

    writeFileSync(authFile, login())
    await expect(launch()).resolves.toBe(home)
  },
  20_000
)

it.each([
  ['Sign in to it again', {}],
  ['Replace its access token', { savedCredentialKind: CODEX_ACCESS_TOKEN_KIND }]
] as const)('answers a terminal launch from the CLI with the whole reason: %s', (what, kind) => {
  const spawn = trackTerminalSpawnDispatch()
  spawn.onPtySpawnDispatched()
  const account = { ...createCodexAccountRecord('A', 'a@x.test', 'A', '/unused'), ...kind }
  const error = new CodexSignInRequiredError(account)
  expect(launchFailureWithoutEffectsCode(error, 'existing', spawn)).toBe(
    `The selected Codex account is signed out. ${what} in Settings > AI Provider Accounts, then try again.`
  )
  // The new workspace is there already, so this launch did leave something.
  expect(launchFailureWithoutEffectsCode(error, 'create-worktree', spawn)).toBeNull()
})
