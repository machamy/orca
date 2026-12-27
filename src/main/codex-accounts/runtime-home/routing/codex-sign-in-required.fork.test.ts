import { existsSync, rmSync, writeFileSync } from 'node:fs'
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
  setRealHomeRoutableForTest,
  setupRuntimeHomeTest,
  teardownRuntimeHomeTest,
  testState
} from '../runtime-home-service-test-harness'
import { createSettings } from '../runtime-home-settings-test-fixtures'
import { CodexManagedHomePath } from '../../managed-homes/codex-managed-home-path'
import { resolveStructuredCodexAccountHomePath } from '../../../runtime/agent-session/environment/structured-agent-account-home'
import { CodexAccountHomeUnusableError, CodexSignInRequiredError } from './codex-sign-in-required'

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
  const startOrca = () => new CodexRuntimeHomeService(store as unknown as Store)
  const service = startOrca()
  const prepare = (unavailableManagedHomePath?: string) =>
    service.prepareForCodexLaunchAsync(
      { runtime: 'host' },
      { HOME: testState.fakeHomeDir, USERPROFILE: testState.fakeHomeDir },
      { unavailableManagedHomePath }
    )
  const launch = async () =>
    resolveCodexHomeAfterManagedAuthReadiness({
      selectedCodexHomePath: await prepare(),
      getSettings: store.getSettings,
      target: { runtime: 'host' },
      resolveCurrent: () => prepare(),
      resolveAfterUnavailable: prepare
    })
  const active = () => store.getSettings().activeCodexManagedAccountIdsByRuntime?.host
  return {
    home,
    authFile: join(home, 'auth.json'),
    launch,
    active,
    prepare,
    service,
    startOrca,
    store
  }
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
  const unusable = new CodexAccountHomeUnusableError(account, 'not ours')
  expect(launchFailureWithoutEffectsCode(unusable, 'existing', spawn)).toBe(unusable.message)
  expect(launchFailureWithoutEffectsCode(error, 'existing', spawn)).toBe(
    `The selected Codex account is signed out. ${what} in Settings > AI Provider Accounts, then try again.`
  )
  // The new workspace is there already, so this launch did leave something.
  expect(launchFailureWithoutEffectsCode(error, 'create-worktree', spawn)).toBeNull()
})

const LOST_HOMES = [
  [
    'folder is gone',
    (home: string) => rmSync(home, { recursive: true }),
    'folder is missing. Sign'
  ],
  [
    'ownership marker is gone',
    (home: string) => rmSync(join(home, '.orca-managed-home')),
    "can't verify this Codex account's folder. Remove and re-add it, or switch"
  ]
] as const

it.each(LOST_HOMES)(
  'never runs or reads another account when the active account’s %s',
  async (_, lose, reason) => {
    const { home, launch, active, service, startOrca, store } = await launchFixture()
    writeFileSync(
      join(testState.fakeHomeDir, '.codex', 'auth.json'),
      createCodexAuthJson('system@x.test', 'S', 's')
    )
    lose(home)

    for (const orca of [service, startOrca()]) {
      const readLaunchHome = () => orca.resolveHostCodexHomePathForLaunchReadOnlyNonBlocking({})
      orca.syncForCurrentSelection()
      expect(() => orca.resolveHostCodexHomePathForLaunchReadOnly()).toThrow(reason)
      expect(() => orca.resolveSelectedHostAccountCodexHomePathForResume()).toThrow(reason)
      await expect(orca.resolveSelectedHostAccountCodexHomePathForResumeAsync()).rejects.toThrow(
        reason
      )
      await expect(orca.prepareForCodexLaunchAsync({ runtime: 'host' }, {})).rejects.toThrow(reason)
      await expect(
        resolveStructuredCodexAccountHomePath({ launchEnv: {}, resolveLaunchHome: readLaunchHome })
      ).rejects.toThrow(reason)
      await expect(orca.prepareForRateLimitFetch({ runtime: 'host' })).resolves.toEqual({
        kind: 'skip'
      })
      expect(active()).toBe('A')
    }

    // What the user chooses still counts.
    setRealHomeRoutableForTest(true)
    store.updateSettings({
      activeCodexManagedAccountId: null,
      activeCodexManagedAccountIdsByRuntime: { host: null, wsl: {} }
    })
    await expect(launch()).resolves.toBeNull()
  }
)

it.each(LOST_HOMES)(
  'opens a shell and another agent’s chat with a CODEX_HOME that Codex refuses when the %s',
  async (_, lose) => {
    const { home, prepare } = await launchFixture()
    lose(home)
    // The harness resets modules, so these must share the service's copy of the error class.
    const { homeForTerminal } = await import('./codex-sign-in-required')
    const { withSelectedCodexHomeForOtherAgent } =
      await import('../../../runtime/agent-session/environment/structured-chat-codex-home-env')
    const shellHome = await homeForTerminal(false, prepare)
    const chat = await withSelectedCodexHomeForOtherAgent({
      agent: 'claude',
      env: {},
      envBeforeSessionMerge: {},
      inheritedEnvToDelete: [],
      explicitLaunchEnv: {},
      sessionEnv: null,
      prepareSelectedCodexHomeForChat: prepare
    })
    for (const refused of [shellHome, chat.env.CODEX_HOME]) {
      expect(refused).toMatch(/codex-accounts/)
      expect(existsSync(refused!)).toBe(false)
    }
    await expect(homeForTerminal(true, prepare)).rejects.toThrow('Settings > AI Provider Accounts')
  }
)

it.each(LOST_HOMES)(
  'tells a new chat and a bot why it cannot start when the %s',
  async (_, lose, reason) => {
    const { home, prepare } = await launchFixture()
    lose(home)
    // The harness resets modules, so these must share the service's copy of the error class.
    const { resolveUncommittedStructuredCreate } =
      await import('../../../runtime/rpc/methods/structured-sessions/creation/structured-agent-session-precommit-refusal')
    const { BotSessionRefusedError } = await import('../../../bots/chats/bot-session-refused-error')
    const refused = await resolveUncommittedStructuredCreate(() => prepare(), 'codex')
    expect(refused).toMatchObject({
      refusal: {
        message: expect.stringContaining(reason),
        details: { reason: 'launchPreparationFailed' },
        createAttemptRefusedBeforeCommit: true
      }
    })
    if (refused === null || typeof refused !== 'object') {
      throw new Error('expected a refusal')
    }
    expect(new BotSessionRefusedError('codex', refused.refusal).message).toContain(reason)
  }
)

it('makes a missing folder anew for a sign-in, and says what to do when only its marker is gone', async () => {
  const { home, launch } = await launchFixture()
  const account = createCodexAccountRecord('A', 'a@x.test', 'A', home)
  rmSync(home, { recursive: true })
  await new CodexManagedHomePath().ensureForReauthentication(account)
  writeFileSync(join(home, 'auth.json'), login())
  await expect(launch()).resolves.toBe(home)

  rmSync(join(home, '.orca-managed-home'))
  await expect(new CodexManagedHomePath().ensureForReauthentication(account)).rejects.toThrow(
    'Remove and re-add it, or switch'
  )
})

// Real time: the waits for these gaps add up to seconds, more on a busy machine.
it('waits out every short gap in the login file, however many came before', async () => {
  const { home, authFile, launch } = await launchFixture()
  for (const gapMs of [200, 1_740, 0, 1_740]) {
    if (gapMs > 0) {
      rmSync(authFile)
      setTimeout(() => writeFileSync(authFile, login()), gapMs)
    }
    await expect(launch()).resolves.toBe(home)
  }
}, 20_000)
