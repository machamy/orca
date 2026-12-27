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
import type { CodexDeviceCodePrompt } from '#shared/agent-accounts/codex/codex-device-code'
import { CODEX_LOGIN_CANCELLED_MESSAGE } from '#shared/agent-accounts/codex/codex-auth-errors'
import type { CodexManagedAccount } from '#shared/agent-accounts/managed-account-types'
import type { Store } from '../persistence/loading-store/store'
import type { RateLimitService } from '../rate-limits/service/rate-limit-service'
import { classifyCodexDeviceCodeFailure } from './login/codex-device-code-login'
import { aId, auth, fixture } from './runtime-home/routing/named-codex-launch-home.test-fixture'

const cli = vi.hoisted(() => ({
  path: '',
  timeoutMs: 900_000,
  shutdown: new Set<() => void>()
}))
const quit = (): void => {
  cli.shutdown.forEach((stop) => stop())
}
vi.mock('../codex-cli/command', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  resolveCodexCommandAsync: async () => cli.path
}))
vi.mock('./login/codex-device-auth-prompt', async (importOriginal) => {
  const actual = await importOriginal<object>()
  return Object.defineProperty({ ...actual }, 'DEVICE_AUTH_TIMEOUT_MS', {
    enumerable: true,
    get: () => cli.timeoutMs
  })
})
vi.mock('../host/host-shutdown-state', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  onHostShutdown: (listener: () => void) => {
    cli.shutdown.add(listener)
    return () => cli.shutdown.delete(listener)
  }
}))

const roots: string[] = []
const pids: number[] = []
const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
afterEach(() => {
  vi.useRealTimers()
  cli.timeoutMs = 900_000
  cli.shutdown.clear()
  pids.splice(0).forEach((pid) => alive(pid) && process.kill(pid, 'SIGKILL'))
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }))
})

const PROMPT = [
  'Follow these steps to sign in with ChatGPT using device code authorization:',
  '1. Open this link in your browser and sign in to your account',
  '   https://auth.openai.com/codex/device',
  '2. Enter this one-time code (expires in 15 minutes)',
  '   TEST-FAKE1',
  ''
].join('\n')
const NEW_LOGIN = auth('new')
/** The login of the account being signed in again, renewed. */
const RENEWED = auth(aId).replace('"refresh_token":"test"', '"refresh_token":"renewed"')
const loginOf = (email: string, workspace?: string, user?: string): string => {
  const claims = { email, 'https://api.openai.com/auth': { chatgpt_user_id: user } }
  const token = `e30.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.`
  const tokens = { id_token: token, access_token: 'fake', refresh_token: 'fake' }
  return JSON.stringify({ auth_mode: 'chatgpt', tokens: { ...tokens, account_id: workspace } })
}
const save = (text: string): string => `printf '%s' '${text}' > "$CODEX_HOME/auth.json"`
const refuse = (line: string): string =>
  `echo 'Error logging in with device code: ${line}' >&2; exit 1`

/**
 * Stands in for `codex login --device-auth`: prints the code, waits to be approved, then runs
 * `ending`. The waiting part is a child that ignores a polite stop, as behind a wrapper script;
 * `outlived` makes that child let go of the output, so the CLI counts as closed without it.
 * `abandoned` runs `ending` while the child still waits.
 */
function fakeCodex(ending: string, { outlived = false, abandoned = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'fake-codex-device-'))
  roots.push(root)
  cli.path = join(root, 'codex')
  const wait =
    `trap "" TERM; echo "$PPID $$" >> "${root}/pids"; n=0; while [ ! -e "${root}/go" ]; do ` +
    `[ -d "${root}" ] && [ $((n += 1)) -lt 1000 ] || exit 1; sleep 0.02; done`
  writeFileSync(
    cli.path,
    `#!/bin/sh\necho "$*" >> '${root}/calls'\ncat <<'EOF'\n${PROMPT}\nEOF\n` +
      `sh -c '${wait}' ${outlived ? '>/dev/null 2>&1 ' : ''}&\n${abandoned ? `while [ ! -s '${root}/pids' ]; do sleep 0.02; done` : 'wait $!'}\n${ending}\n`
  )
  chmodSync(cli.path, 0o755)
  const read = (file: string): string =>
    existsSync(join(root, file)) ? readFileSync(join(root, file), 'utf8') : ''
  return {
    calls: () => read('calls').split('\n').filter(Boolean),
    approve: () => writeFileSync(join(root, 'go'), ''),
    /** The CLI and the child that waits. */
    processes: async () => {
      await vi.waitFor(() => expect(read('pids')).toMatch(/\d+ \d+\n/), 5_000)
      const found = read('pids').trim().split(/\s+/).map(Number)
      pids.push(...found)
      return found
    }
  }
}

async function accountsFixture() {
  const { store, service, a } = await fixture(false)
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
  /** Everything a sign-in may not change unless it succeeds. */
  const held = () => ({
    login: readFileSync(join(a, 'auth.json'), 'utf8'),
    files: readdirSync(a).sort(),
    homes: readdirSync(join(a, '..', '..')).sort(),
    settings: store.getSettings()
  })
  const signIn = (accountId?: string) => {
    const cancel = new AbortController()
    const prompted = Promise.withResolvers<CodexDeviceCodePrompt>()
    const onSaving = vi.fn()
    const on = { onPrompt: prompted.resolve, onSaving }
    const done = accounts.signInWithDeviceCodeHere(accountId, cancel.signal, on)
    return { cancel: () => cancel.abort(), prompted: prompted.promise, onSaving, done }
  }
  return { accounts, store, home: a, held, signIn, runtimeHome: service }
}

describe.skipIf(process.platform === 'win32')('Codex device code sign-in on this computer', () => {
  it('shows the code and adds the account once it is approved', async () => {
    const codex = fakeCodex(save(NEW_LOGIN))
    const { store, signIn } = await accountsFixture()
    vi.setSystemTime(1_800_000_000_000)
    const adding = signIn()

    const prompt = await adding.prompted
    expect(prompt).toEqual({
      url: 'https://auth.openai.com/codex/device',
      userCode: 'TEST-FAKE1',
      expiresAt: 1_800_000_900_000
    })
    expect(codex.calls()).toEqual(['login --device-auth -c cli_auth_credentials_store=file'])
    codex.approve()

    expect(await adding.done).toMatchObject({ ok: true })
    const row = store.getSettings().codexManagedAccounts.at(-1)!
    expect(row).toMatchObject({ email: 'new@synthetic.test', providerAccountId: 'new' })
    const saved = join(row.managedHomePath, 'auth.json')
    expect(readFileSync(saved, 'utf8')).toBe(NEW_LOGIN)
    expect(statSync(saved).mode & 0o777).toBe(0o600)
  })

  it('replaces the login of an account only with the approved one', async () => {
    const codex = fakeCodex(save(RENEWED))
    const { store, held, signIn } = await accountsFixture()
    const again = signIn(aId)
    await again.prompted
    expect(held().login).toBe(auth(aId))
    again.onSaving.mockImplementation(() => expect(held().login).toBe(auth(aId)))
    codex.approve()
    expect(await again.done).toMatchObject({ ok: true })
    expect(again.onSaving).toHaveReturnedTimes(1)
    expect(held().login).toBe(RENEWED)
    const row = store.getSettings().codexManagedAccounts.find((entry) => entry.id === aId)!
    expect(row).toMatchObject({ email: `${aId}@synthetic.test`, providerAccountId: aId })
  })

  const own = `${aId}@synthetic.test`
  it.each([
    ['another person and workspace', undefined, NEW_LOGIN, 'other-account'],
    ['another person in the workspace', undefined, loginOf('x@x.test', aId), 'other-account'],
    ['the person in another workspace', 'me', loginOf(own, 'other', 'me'), 'other-account'],
    ['another user under the same email', 'me', loginOf(own, aId, 'you'), 'other-account'],
    ['a login that names no user', 'me', loginOf(own, aId), 'unclear-account'],
    ['the user under a new email', 'me', loginOf('new@x.test', aId, 'me'), null],
    ['the same email, no user known yet', undefined, loginOf(own, aId, 'me'), null]
  ])('signs in again with %s only if it is the same account', async (_, user, login, failure) => {
    fakeCodex(save(login)).approve()
    const { store, home, held, signIn, accounts } = await accountsFixture()
    if (user) {
      writeFileSync(join(home, 'auth.json'), loginOf(own, aId, user))
      await accounts.listAccounts()
      expect(store.getSettings().codexManagedAccounts[0].chatgptUser?.id).toBe(user)
    }
    const before = held()
    const again = signIn(aId)
    if (failure) {
      expect(await again.done).toEqual({ ok: false, failure })
      expect(held()).toEqual(before)
      expect(again.onSaving).not.toHaveBeenCalled()
    } else {
      expect(await again.done).toMatchObject({ ok: true })
      expect(held().login).toBe(login)
    }
  })

  type Case = {
    row?: Partial<CodexManagedAccount>
    /** What the account's home holds; null for no file. */
    file: string | null
    approved: string
    failure?: 'other-account' | 'unclear-account'
  }
  const signedOut = { signedOutAt: 1 }
  const noWorkspace = { providerAccountId: null, workspaceAccountId: null }
  const me = loginOf(own, aId, 'me')
  const you = loginOf(own, aId, 'you')
  const known = {
    chatgptUser: {
      id: 'me',
      email: own,
      providerAccountId: aId,
      workspaceAccountId: aId,
      lastAuthenticatedAt: 1
    },
    workspaceAccountId: aId,
    lastAuthenticatedAt: 1
  }
  it.each<[string, Case]>([
    ['a known user', { row: known, file: me, approved: you, failure: 'other-account' }],
    ['a user listing learns', { file: me, approved: you, failure: 'other-account' }],
    ['a signed-out row', { row: signedOut, file: me, approved: you, failure: 'other-account' }],
    [
      'no workspace anywhere',
      {
        row: noWorkspace,
        file: loginOf(own, undefined, 'me'),
        approved: loginOf(own, undefined, 'you'),
        failure: 'other-account'
      }
    ],
    [
      'a workspace only the file has',
      {
        row: { ...noWorkspace, ...signedOut },
        file: me,
        approved: loginOf(own, 'org-else', 'me'),
        failure: 'other-account'
      }
    ],
    ['a file of someone else', { row: known, file: you, approved: me, failure: 'unclear-account' }],
    ['that someone else', { row: known, file: you, approved: you, failure: 'unclear-account' }],
    [
      "a file with the row's user in another case",
      { row: known, file: loginOf(own, aId, 'ME'), approved: me, failure: 'unclear-account' }
    ],
    [
      'a cut file',
      { file: '{"auth_mode":"chatgpt","tok', approved: me, failure: 'unclear-account' }
    ],
    ['an API key', { file: '{"OPENAI_API_KEY":"sk-x"}', approved: me, failure: 'unclear-account' }],
    [
      'another user once signed out',
      { row: { ...known, ...signedOut }, file: null, approved: you, failure: 'other-account' }
    ],
    ['the user of a known row', { row: known, file: me, approved: me }],
    ['the user of a cut file', { row: known, file: '{"auth_mode":"chatgpt","tok', approved: me }],
    ['the user of a signed-out row', { row: signedOut, file: me, approved: me }],
    [
      'that user under a new email',
      { row: signedOut, file: me, approved: loginOf('new@x.test', aId, 'me') }
    ],
    [
      'the user without a workspace',
      {
        row: noWorkspace,
        file: loginOf(own, undefined, 'me'),
        approved: loginOf(own, undefined, 'me')
      }
    ],
    ['a signed-out user', { row: { ...known, ...signedOut }, file: null, approved: me }],
    ['a signed-out user no row knows', { row: signedOut, file: null, approved: me }],
    ['a signed-out user with an empty file', { row: signedOut, file: '', approved: me }],
    [
      'a signed-out user with an emptied file',
      { row: signedOut, file: '{"auth_mode":"chatgpt","tokens":null}', approved: me }
    ]
  ])('goes by the row and its file to sign in %s', async (_, { row, file, approved, failure }) => {
    fakeCodex(save(approved)).approve()
    const { store, home, signIn, accounts } = await accountsFixture()
    store.updateSettings({
      codexManagedAccounts: store
        .getSettings()
        .codexManagedAccounts.map((entry) => (entry.id === aId ? { ...entry, ...row } : entry))
    })
    const path = join(home, 'auth.json')
    if (file === null) {
      rmSync(path)
    } else {
      writeFileSync(path, file)
    }
    await accounts.listAccounts()
    const before = store.getSettings()
    const result = await signIn(aId).done
    if (failure) {
      expect(result).toEqual({ ok: false, failure })
      expect(existsSync(path) ? readFileSync(path, 'utf8') : null).toBe(file)
      expect(store.getSettings()).toEqual(before)
    } else {
      expect(result).toMatchObject({ ok: true })
      expect(readFileSync(path, 'utf8')).toBe(approved)
    }
  })

  it('checks the home again right before it replaces the login', async () => {
    fakeCodex(save(me)).approve()
    const { home, signIn, accounts } = await accountsFixture()
    const path = join(home, 'auth.json')
    writeFileSync(path, me)
    await accounts.listAccounts()
    const again = signIn(aId)
    again.onSaving.mockImplementation(() => writeFileSync(path, you))
    expect(await again.done).toEqual({ ok: false, failure: 'unclear-account' })
    expect(readFileSync(path, 'utf8')).toBe(you)
  })

  it.each(['cancelled', 'unreadable'])(
    'keeps file and row on one account when accounts are listed before a replacement is %s',
    async (how) => {
      fakeCodex(save(NEW_LOGIN)).approve()
      const { accounts, store, home, held } = await accountsFixture()
      const before = held()
      const cancel = new AbortController()
      const paths = accounts['managedHomePaths']
      const assertHome = paths.assert.bind(paths)
      let listed = false
      vi.spyOn(paths, 'assert').mockImplementation(async (...args) => {
        if (!listed && readFileSync(join(home, 'auth.json'), 'utf8') === NEW_LOGIN) {
          listed = true
          await accounts.listAccounts()
          if (how === 'unreadable') {
            throw new Error('not readable')
          }
          cancel.abort()
        }
        return assertHome(...args)
      })
      // Only a paired phone may still put another ChatGPT account in an account's place.
      const channel = { signal: cancel.signal, onPrompt: () => {}, nextCode: async () => '' }
      await expect(accounts.signInWithDeviceCode(channel, aId)).rejects.toThrow(
        how === 'unreadable' ? 'not readable' : CODEX_LOGIN_CANCELLED_MESSAGE
      )
      expect(listed).toBe(true)
      expect(held()).toEqual(before)
      await accounts.listAccounts()
      expect(held()).toEqual(before)

      writeFileSync(join(home, 'auth.json'), NEW_LOGIN)
      await accounts.listAccounts()
      expect(store.getSettings().codexManagedAccounts[0].email).toBe('new@synthetic.test')
    }
  )

  it('reports the account it saved when a cancel comes too late', async () => {
    fakeCodex(save(RENEWED)).approve()
    const { held, signIn, runtimeHome } = await accountsFixture()
    const again = signIn(aId)
    vi.spyOn(runtimeHome, 'syncForCurrentSelection').mockImplementationOnce(() => {
      expect(again.onSaving).toHaveBeenCalledTimes(1)
      again.cancel()
    })
    expect(await again.done).toMatchObject({ ok: true })
    expect(held().login).toBe(RENEWED)
  })

  it.each([
    ['no file', 'exit 0', 'failed'],
    ['a cut file', save('{"auth_mode":"chatgpt","tok'), 'failed'],
    ['an API key', save('{"OPENAI_API_KEY":"sk-x"}'), 'failed'],
    [
      'no refresh token',
      save(NEW_LOGIN.replace('"refresh_token":"test"', '"refresh_token":""')),
      'failed'
    ],
    [
      'a refusal',
      refuse('device code login is not enabled for this Codex server. Use the browser login.'),
      'not-enabled'
    ],
    ['a login and an error', `${save(NEW_LOGIN)}; exit 1`, 'failed']
  ])('keeps the old login and adds nothing when the CLI leaves %s', async (_, ending, failure) => {
    const codex = fakeCodex(ending)
    codex.approve()
    const { held, signIn } = await accountsFixture()
    const before = held()
    expect(await signIn(aId).done).toEqual({ ok: false, failure })
    expect(held()).toEqual(before)
    expect(await signIn().done).toEqual({ ok: false, failure })
    expect(held()).toEqual(before)
  })

  it('puts the old login back when saving the account fails after it was replaced', async () => {
    const codex = fakeCodex(save(RENEWED))
    codex.approve()
    const { held, signIn, runtimeHome } = await accountsFixture()
    const before = held()
    vi.spyOn(runtimeHome, 'syncForCurrentSelection').mockImplementationOnce(() => {
      throw new Error('not synced')
    })
    await expect(signIn(aId).done).rejects.toThrow('not synced')
    expect(held()).toEqual(before)
  })

  it.each([
    ['cancelling', 'cancelled'],
    ['a code nobody approves in time', 'expired'],
    ['quitting', 'superseded'],
    ['quitting, which closes the window first,', 'cancelled']
  ])('%s ends every process and keeps the old login', async (how, failure) => {
    const codex = fakeCodex(save(NEW_LOGIN))
    const { held, signIn } = await accountsFixture()
    const before = held()
    if (failure === 'expired') {
      cli.timeoutMs = 700
    }
    const again = signIn(aId)
    await again.prompted
    const processes = await codex.processes()
    if (failure === 'cancelled') {
      again.cancel()
    }
    if (how.startsWith('quitting')) {
      quit()
      // Orca itself is gone well before a forced stop two seconds later.
      await vi.waitFor(() => expect(processes.filter(alive)).toEqual([]), 1_000)
    }
    expect(await again.done).toEqual({ ok: false, failure })
    expect(processes.filter(alive)).toEqual([])
    expect(held()).toEqual(before)
  })

  it('leaves nothing of a token check when Orca is gone right after quitting', async () => {
    const codex = fakeCodex('exit 0', { outlived: true })
    const { accounts, held } = await accountsFixture()
    const before = held()
    const request = { label: 'Team token', token: 'at-fork-test-token-0001' }
    const saving = accounts.saveAccessToken(request, new AbortController().signal)
    const processes = await codex.processes()
    quit()
    await vi.waitFor(() => expect(processes.filter(alive)).toEqual([]), 500)
    expect(await saving).toEqual({ ok: false, failure: 'cancelled' })
    expect(held()).toEqual(before)
  })

  it.each(['device code', 'token'])(
    'still ends what outlived a cancelled %s sign-in when Orca quits next',
    async (kind) => {
      const codex = fakeCodex('exit 0', { outlived: true })
      const { accounts, signIn } = await accountsFixture()
      const idle = cli.shutdown.size
      const cancel = new AbortController()
      const request = { label: 'Team token', token: 'at-fork-test-token-0001' }
      const running =
        kind === 'token'
          ? { cancel: () => cancel.abort(), done: accounts.saveAccessToken(request, cancel.signal) }
          : signIn()
      const [parent, child] = await codex.processes()
      running.cancel()
      await vi.waitFor(() => expect(alive(parent)).toBe(false), 1_000)
      expect(alive(child)).toBe(true)
      quit()
      await vi.waitFor(() => expect(alive(child)).toBe(false), 500)
      // Well before the forced stop would come: from here on, the group's number is anyone's.
      await vi.waitFor(() => expect(cli.shutdown.size).toBe(idle), 1_000)
      expect(await running.done).toEqual({ ok: false, failure: 'cancelled' })
    }
  )

  it.each([
    ['device code', true],
    ['device code', false],
    ['token', true],
    ['token', false]
  ])('ends what a failed %s sign-in leaves behind (output let go: %s)', async (kind, outlived) => {
    const codex = fakeCodex('exit 1', { outlived, abandoned: true })
    const { accounts, signIn } = await accountsFixture()
    const idle = cli.shutdown.size
    const request = { label: 'Team token', token: 'at-fork-test-token-0001' }
    const signal = new AbortController().signal
    const running = kind === 'token' ? accounts.saveAccessToken(request, signal) : signIn().done
    const [, child] = await codex.processes()
    expect(await running).toEqual({ ok: false, failure: 'failed' })
    await vi.waitFor(() => expect(alive(child)).toBe(false), 500)
    await vi.waitFor(() => expect(cli.shutdown.size).toBe(idle), 1_000)
  })

  it('leaves what a finished sign-in started alone', async () => {
    const codex = fakeCodex(save(RENEWED), { outlived: true, abandoned: true })
    const { signIn } = await accountsFixture()
    const idle = cli.shutdown.size
    const running = signIn(aId)
    const [, child] = await codex.processes()
    expect(await running.done).toMatchObject({ ok: true })
    expect(cli.shutdown.size).toBe(idle)
    expect(alive(child)).toBe(true)
  })

  it('ends a browser sign-in too when quitting', async () => {
    const codex = fakeCodex('exit 0')
    const { accounts } = await accountsFixture()
    const running = accounts.addAccount()
    const [login] = await codex.processes()
    const busy = expect(running).rejects.toThrow(CODEX_LOGIN_CANCELLED_MESSAGE)
    quit()
    await busy
    await vi.waitFor(() => expect(alive(login)).toBe(false), 2_000)
  })

  it('drops a login approved just before the cancel, even from a CLI that lingers', async () => {
    const codex = fakeCodex(`${save(NEW_LOGIN)}; touch "$CODEX_HOME/written"; sleep 30`)
    const { home, held, signIn } = await accountsFixture()
    const before = held()
    const again = signIn(aId)
    await again.prompted
    codex.approve()
    await vi.waitFor(
      () => expect(existsSync(join(home, '.orca-reauth-login', 'written'))).toBe(true),
      5_000
    )
    again.cancel()
    expect(await again.done).toEqual({ ok: false, failure: 'cancelled' })
    expect(held()).toEqual(before)
  })

  it('stops the running sign-in for a newer one, and a waiting one for any later change', async () => {
    const codex = fakeCodex(save(NEW_LOGIN))
    const { accounts, store, signIn } = await accountsFixture()
    const first = signIn()
    await first.prompted
    const second = signIn()
    expect(await first.done).toEqual({ ok: false, failure: 'superseded' })
    await second.prompted
    expect(codex.calls()).toHaveLength(2)

    // Something that a new sign-in can't stop holds the queue, as saving a token does.
    second.cancel()
    await second.done
    const busy = Promise.withResolvers<void>()
    const holding = accounts['serializeMutation'](() => busy.promise)
    const waiting = signIn()
    const later = signIn()
    expect(await waiting.done).toEqual({ ok: false, failure: 'superseded' })
    const selected = accounts.selectAccount(aId)
    expect(await later.done).toEqual({ ok: false, failure: 'superseded' })
    busy.resolve()
    await holding
    await selected
    expect(store.getSettings().activeCodexManagedAccountId).toBe(aId)
    expect(codex.calls()).toHaveLength(2)
  })

  it('tells a paired phone why it failed, without the code', async () => {
    fakeCodex(refuse('device auth failed with status 403')).approve()
    const { accounts } = await accountsFixture()
    const onPrompt = vi.fn()
    const signal = new AbortController().signal
    const failed = accounts.signInWithDeviceCode({ signal, onPrompt, nextCode: async () => '' })
    await expect(failed).rejects.toThrow('OpenAI refused the device code sign-in.')
    await expect(failed).rejects.not.toThrow('TEST-FAKE1')
    expect(onPrompt).toHaveBeenCalledWith({
      url: 'https://auth.openai.com/codex/device',
      userCode: 'TEST-FAKE1',
      needsCode: false
    })
  })
})

it.each([
  ["error: unexpected argument '--device-auth' found", 'cli-too-old'],
  ['Codex CLI not found.', 'cli-missing'],
  ['ChatGPT login is disabled. Use API key login instead.', 'login-disabled'],
  ['Login is restricted to workspace id(s) ws.', 'other-workspace'],
  ['device auth timed out after 15 minutes', 'expired'],
  ['device code request failed with status 403 Forbidden', 'refused'],
  ['device code request failed with status 503', 'unreachable'],
  ['failed to request device code: error sending request', 'unreachable'],
  ['device code exchange failed: error', 'unreachable']
])('reads `%s` from the CLI as %s', (output, failure) => {
  const message = output.startsWith('Codex CLI') ? output : `Codex login failed: ${PROMPT}${output}`
  expect(classifyCodexDeviceCodeFailure(message)).toBe(failure)
})
