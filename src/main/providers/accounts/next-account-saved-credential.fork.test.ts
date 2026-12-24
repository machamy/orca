import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import type { ClaudeManagedAccount } from '../../../shared/agent-accounts/managed-account-types'
import { hasSwitchDestination } from '../../../shared/agent-accounts/switch-destination'
import { otherHostAccountsSkipReason } from './automatic-switch-reason'
import { claudeRecoveryLogin } from './next-account-sign-in'

// The System default login is signed in, so only the account's kind can rule it out.
vi.mock('../../rate-limits/providers/claude/claude-oauth-credentials', () => ({
  readClaudeOAuthCredentials: async () => ({ token: 'live', hasRefreshableCredentials: true })
}))

const roots: string[] = []
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })))

const account = (authMethod: ClaudeManagedAccount['authMethod']): ClaudeManagedAccount => ({
  id: authMethod,
  email: 'me@example.test',
  authMethod,
  managedAuthPath: '/unused',
  createdAt: 0,
  updatedAt: 0,
  lastAuthenticatedAt: 0
})

it('says no switch is possible when only API key and token accounts are left', () => {
  const pasted = [account('api-key'), account('oauth-token')]
  expect(hasSwitchDestination(pasted, null, new Set())).toBe(false)
  expect(hasSwitchDestination([...pasted, account('subscription-oauth')], null, new Set())).toBe(
    true
  )
})

it('tells a person to resume an account only when that would make a switch possible', () => {
  const accounts = [account('subscription-oauth'), account('api-key')]
  for (const paused of [[], ['api-key']]) {
    expect(otherHostAccountsSkipReason(accounts, 'subscription-oauth', new Set(paused))).toBe(
      'no-other-account'
    )
  }
  expect(otherHostAccountsSkipReason(accounts, 'api-key', new Set(['subscription-oauth']))).toBe(
    'all-paused'
  )
})

it('never offers an API key or token account to automatic switching, even named after the subscription', async () => {
  const root = mkdtempSync(join(tmpdir(), 'next-account-key-'))
  roots.push(root)
  mkdirSync(join(root, '.claude'))
  writeFileSync(
    join(root, '.claude', '.claude.json'),
    JSON.stringify({ oauthAccount: { emailAddress: 'me@example.test' } })
  )
  const router: Parameters<typeof claudeRecoveryLogin>[0] = Object.assign(Object.create(null), {
    userHome: root,
    systemDefaultHome: () => join(root, '.claude'),
    userConfigDir: () => undefined,
    accountHome: (id: string) => join(root, 'accounts', id)
  })
  const readLogin = claudeRecoveryLogin(router, {})

  expect(await (await readLogin(account('subscription-oauth'))).checkLogin?.()).toBe(true)
  expect((await readLogin(account('api-key'))).checkLogin).toBeUndefined()
  expect((await readLogin(account('oauth-token'))).checkLogin).toBeUndefined()
})
