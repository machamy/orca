import { expect, it, vi } from 'vitest'
import { ClaudeAccountService } from '../../claude-accounts/service'
import { registerClaudeAccountIpcHandlers } from './claude-accounts'
import { registerLazyClaudeAccountHandlers } from './lazy-claude-accounts-handlers'

const registered = vi.hoisted(() => new Set<string>())
vi.mock('electron', () => ({
  app: { getPath: () => '/tmp/orca-test', on: vi.fn(), isPackaged: false },
  shell: {},
  ipcMain: { handle: (channel: string) => registered.add(channel) }
}))

// A handler missing from the lazy channel list is unreachable, with no error until someone clicks it.
it('exposes every Claude account handler, including the fork API key and token one', () => {
  const unused = (): never => {
    throw new Error('not called while registering')
  }
  const accounts: ClaudeAccountService = Object.create(ClaudeAccountService.prototype)
  const handled = new Set<string>()
  registerClaudeAccountIpcHandlers(accounts, unused, {
    handle: (channel) => {
      handled.add(channel)
    }
  })

  registerLazyClaudeAccountHandlers(accounts, unused)

  expect(handled).toContain('claudeAccounts:addApiKey')
  expect([...handled].filter((channel) => !registered.has(channel))).toEqual([])
})
