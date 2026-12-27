import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import type { ClaudeManagedAccount } from '#shared/agent-accounts/managed-account-types'
import { createEmptyRateLimitState } from '#shared/agent-usage/rate-limits/rate-limit-state-factory'
import { getDefaultSettings } from '#shared/orca-profiles/constants'
import type { GlobalSettings } from '#shared/settings/global-settings-types'
import { claudeApiKeyFile } from './claude-api-key-store'
import { ForkClaudeAccountService } from './fork-claude-account-service'

// Neither listing nor removing an account may reach the real Keychain.
vi.mock('../macos-keychain/generic-password', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  execSecurityCommand: async () => {
    throw new Error('The specified item could not be found in the keychain.')
  },
  isKeychainNotFoundError: () => true,
  readKeychainPassword: async () => null
}))

// The phone's sources sit outside this type-check project, so its parser is loaded by path.
const PHONE_PARSER: string = '../../../mobile/src/accounts/accounts-snapshot'

const roots: string[] = []
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })))

function serviceWith(saved: Pick<ClaudeManagedAccount, 'id' | 'authMethod' | 'apiKeyHint'>[]) {
  const root = mkdtempSync(join(tmpdir(), 'claude-key-service-'))
  roots.push(root)
  const accountHome = (id: string): string => join(root, id, 'home')
  for (const { id } of saved) {
    mkdirSync(accountHome(id), { recursive: true })
  }
  let settings: GlobalSettings = {
    ...getDefaultSettings('/tmp'),
    claudeManagedAccounts: saved.map((account) => ({
      email: `Name of ${account.id}`,
      managedAuthPath: accountHome(account.id),
      createdAt: 1,
      updatedAt: 1,
      lastAuthenticatedAt: 1,
      ...account
    }))
  }
  // Leaves the folder in place, so only the key's own deletion can take the key file.
  const removeAccountFolder = vi.fn(async () => {})
  const syncForCurrentSelection = vi.fn(async () => {})
  const disk = { settings }
  const store = {
    getSettings: () => settings,
    updateSettings: (patch: Partial<GlobalSettings>) => {
      settings = { ...settings, ...patch }
    },
    flushPendingOrThrowAsync: async () => {
      disk.settings = settings
    }
  }
  const service = new ForkClaudeAccountService(
    store,
    {
      evictInactiveClaudeCache: vi.fn(),
      refreshForClaudeAccountChange: vi.fn(async () => createEmptyRateLimitState())
    },
    {
      router: {
        accountHome,
        userConfigDir: () => join(root, 'personal'),
        systemDefaultHome: () => join(root, 'personal'),
        copiedLoginIntoSystemDefault: () => false,
        copiedLoginIntoSystemDefaultAsync: async () => false,
        coveredBySystemDefault: () => false,
        userHome: '/unused',
        systemDefaultLoginAsync: async () => null
      },
      syncForCurrentSelection,
      publishAll: async () => {},
      prepareAccountFolder: vi.fn(),
      removeAccountFolder,
      getRuntimeConfigDir: () => '/unused'
    }
  )
  return { service, accountHome, removeAccountFolder, syncForCurrentSelection, disk }
}

it('deletes a removed account key, but only once the account is gone', async () => {
  const { service, accountHome, removeAccountFolder, syncForCurrentSelection, disk } = serviceWith([
    { id: 'key', authMethod: 'api-key' }
  ])
  const keyFile = claudeApiKeyFile(accountHome('key'))
  writeFileSync(keyFile, 'sk-ant-api03-orcaForkTestKey_000000000000')

  removeAccountFolder.mockRejectedValueOnce(new Error('in use'))
  await expect(service.removeAccount('key')).rejects.toThrow()
  expect(existsSync(keyFile)).toBe(true)

  // The account is gone before the last publish, so a failure there must not keep its key.
  syncForCurrentSelection
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error('publish failed'))
  await expect(service.removeAccount('key')).rejects.toThrow('publish failed')
  expect(service.listAccounts().accounts).toEqual([])
  expect(existsSync(keyFile)).toBe(false)
  // A crash now must not bring the removed account back.
  expect(disk.settings.claudeManagedAccounts).toEqual([])
})

it('says so when a removed account leaves its key behind, and tries again when asked', async () => {
  const { service, accountHome } = serviceWith([{ id: 'key', authMethod: 'api-key' }])
  const keyFile = claudeApiKeyFile(accountHome('key'))
  // A folder in the key's place cannot be deleted as a file.
  mkdirSync(keyFile)

  await expect(service.removeAccount('key')).rejects.toThrow('could not be deleted')
  expect(service.listAccounts().accounts).toEqual([])

  rmSync(keyFile, { recursive: true })
  writeFileSync(keyFile, 'sk-ant-api03-orcaForkTestKey_000000000000')
  expect((await service.removeAccount('key')).accounts).toEqual([])
  expect(existsSync(keyFile)).toBe(false)
  await expect(service.removeAccount('key')).rejects.toThrow('no longer exists')
})

it('lists pasted credentials in a form the phone accepts', async () => {
  const { decodeAccountsSnapshot } = await import(PHONE_PARSER)
  const { service } = serviceWith([
    { id: 'key', authMethod: 'api-key', apiKeyHint: 'k123' },
    { id: 'token', authMethod: 'oauth-token', apiKeyHint: 't456' }
  ])

  const sent: unknown = JSON.parse(
    JSON.stringify({
      claude: service.listAccounts(),
      codex: { accounts: [], activeAccountId: null },
      rateLimits: createEmptyRateLimitState()
    })
  )

  expect(decodeAccountsSnapshot(sent).claude.accounts).toMatchObject([
    { id: 'key', savedCredentialKind: 'api-key', apiKeyHint: 'k123' },
    { id: 'token', savedCredentialKind: 'oauth-token', apiKeyHint: 't456' }
  ])
})
