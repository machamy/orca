import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { installFakeAppEnvironment } from '../../../../config/scripts/test-runtime/environment/vitest-host-ports-setup'
import type { Store } from '../../persistence/loading-store/store'
import type { RateLimitService } from '../../rate-limits/service/rate-limit-service'
import { createSettings } from '../runtime-home/runtime-home-settings-test-fixtures'
import {
  createStore,
  setupRuntimeHomeTest,
  teardownRuntimeHomeTest,
  testState
} from '../runtime-home/runtime-home-service-test-harness'

vi.mock(import('node:os'), async (importOriginal) => ({
  ...(await importOriginal()),
  homedir: () => testState.fakeHomeDir
}))

const GOOD = 'good.agent-identity-token-0001'
const EXPIRED = 'expired.agent-identity-token-0002'
const originalPath = process.env.PATH

// Stands in for `codex login --with-access-token`: records argv and writes an agent-identity login.
const FAKE_CODEX = `#!/usr/bin/env node
const fs = require('node:fs')
const path = require('node:path')
const home = process.env.CODEX_HOME
fs.appendFileSync(process.env.FAKE_CODEX_ARGV_LOG, JSON.stringify(process.argv.slice(2)) + '\\n')
let token = ''
process.stdin.on('data', (chunk) => { token += chunk })
process.stdin.on('end', () => {
  if (token.startsWith('good')) {
    fs.writeFileSync(path.join(home, 'auth.json'), JSON.stringify({
      auth_mode: 'agentIdentity',
      agent_identity: { agent_runtime_id: 'runtime-1', agent_private_key: 'key-1' }
    }))
    process.exit(0)
  }
  process.stderr.write('Error logging in with access token: token expired (' + token + ')\\n')
  process.exit(1)
})
`

let argvLog = ''

beforeEach(() => {
  setupRuntimeHomeTest()
  installFakeAppEnvironment({ getPath: () => testState.userDataDir })
  const bin = join(testState.fakeHomeDir, 'fake-bin')
  mkdirSync(bin, { recursive: true })
  writeFileSync(join(bin, 'codex'), FAKE_CODEX)
  chmodSync(join(bin, 'codex'), 0o755)
  argvLog = join(testState.fakeHomeDir, 'codex-argv.log')
  process.env.FAKE_CODEX_ARGV_LOG = argvLog
  process.env.PATH = `${bin}:${originalPath}`
})
afterEach(() => {
  process.env.PATH = originalPath
  delete process.env.FAKE_CODEX_ARGV_LOG
  teardownRuntimeHomeTest()
})

async function createService() {
  const store = createStore(createSettings({ codexManagedAccounts: [] }))
  const { CodexRuntimeHomeService } = await import('../runtime-home-service')
  const { CodexAccountService } = await import('../service')
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: account code reads only getSettings and updateSettings, which the double implements; Store is a class.
  const accountStore = store as unknown as Store
  const service = new CodexAccountService(
    accountStore,
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: account changes call only refreshForCodexAccountChange; RateLimitService is a class.
    { refreshForCodexAccountChange: async () => {} } as unknown as RateLimitService,
    new CodexRuntimeHomeService(accountStore)
  )
  return { service, store }
}

const managedRoot = (): string => join(testState.userDataDir, 'codex-accounts')

it.skipIf(process.platform === 'win32')(
  'signs a labelled account in through stdin and keeps the token out of argv and settings',
  async () => {
    const { service, store } = await createService()

    const state = await service.accessTokens.add({ label: ' Work ', accessToken: GOOD })

    const [account] = store.getSettings().codexManagedAccounts
    expect(account).toMatchObject({ email: 'Work', loginKind: 'access-token' })
    expect(state.accounts.map((entry) => entry.email)).toEqual(['Work'])
    expect(store.getSettings().activeCodexManagedAccountId).toBe(account.id)
    expect(existsSync(join(account.managedHomePath, 'auth.json'))).toBe(true)
    expect(readFileSync(argvLog, 'utf8').trim()).toBe('["login","--with-access-token"]')
    expect(JSON.stringify(store.getSettings())).not.toContain(GOOD)
  }
)

it.skipIf(process.platform === 'win32')(
  'leaves no account or folder behind and no token in the error when the login is refused',
  async () => {
    const { service, store } = await createService()

    const failure = await service.accessTokens.add({ label: 'Old', accessToken: EXPIRED }).then(
      () => null,
      (error: Error) => error
    )

    expect(failure?.message).toBe('Codex access token sign-in failed (expired).')
    expect(failure?.message).not.toContain(EXPIRED)
    expect(store.getSettings().codexManagedAccounts).toEqual([])
    expect(existsSync(managedRoot()) ? readdirSync(managedRoot()) : []).toEqual([])
  }
)

it.skipIf(process.platform === 'win32')(
  'keeps the working login and label when a new token is refused',
  async () => {
    const { service, store } = await createService()
    await service.accessTokens.add({ label: 'Work', accessToken: GOOD })
    const [account] = store.getSettings().codexManagedAccounts
    const authBefore = readFileSync(join(account.managedHomePath, 'auth.json'), 'utf8')

    await expect(service.accessTokens.reauthenticate(account.id, EXPIRED)).rejects.toThrow(
      '(expired)'
    )

    expect(readFileSync(join(account.managedHomePath, 'auth.json'), 'utf8')).toBe(authBefore)
    expect(store.getSettings().codexManagedAccounts).toEqual([account])
  }
)
