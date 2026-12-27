import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { signInCodexAccount } from '@/components/status-bar/accounts/codex-sign-in-action'
import { registerAppHttpLinkStateAccessor } from '@/lib/browser/navigation/app-http-link-open'
import {
  registerHttpLinkStoreAccessor,
  registerWorkspaceHttpLinkBrowserOpener
} from '@/lib/browser/navigation/http-link-routing'
import { useAppStore } from '@/store/index'
import { CODEX_ACCESS_TOKEN_PAGE_URL } from '#shared/agent-accounts/codex/codex-access-token'
import { openCodexAccessTokenPage } from './codex-access-token-page'
import { signInToCodexAccount } from './codex-account-sign-in'

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), dismiss: vi.fn() }))
vi.mock('sonner', () => ({ toast }))

const reauthenticate = vi.fn()
const openUrl = vi.fn(async () => {})
const account = { id: 'token-account', email: 'Team token', savedCredentialKind: 'access-token' }
const state = (fields: object): void =>
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: only the fields these paths read are given.
  useAppStore.setState(fields as Partial<ReturnType<typeof useAppStore.getState>>)

beforeEach(() => {
  vi.stubGlobal('window', {
    api: { codexAccounts: { reauthenticate }, shell: { openUrl } }
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it('leads a token account to its settings instead of signing it in', async () => {
  const openSettingsTarget = vi.fn()
  const openSettingsPage = vi.fn()
  state({ settings: { codexManagedAccounts: [account] }, openSettingsTarget, openSettingsPage })

  expect(await signInToCodexAccount(account.id)).toBe(false)
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a refused sign-in reads nothing else.
  const menu = {
    accountState: { accounts: [{ id: account.id, email: account.email }] },
    isSwitching: false,
    reauthenticatingAccountId: null
  } as unknown as Parameters<typeof signInCodexAccount>[2]
  await signInCodexAccount(account.id, { runtime: 'host', wslDistro: null }, menu)

  expect(reauthenticate).not.toHaveBeenCalled()
  expect(toast.error).toHaveBeenCalledTimes(2)
  toast.error.mock.calls[0][1].action.onClick()
  expect(openSettingsTarget).toHaveBeenCalledWith(
    expect.objectContaining({ pane: 'accounts', sectionId: 'accounts-codex' })
  )
  expect(openSettingsPage).toHaveBeenCalled()
})

it('opens the token page in this computer’s browser even when links open in Orca', () => {
  const openInOrca = vi.fn(async () => null)
  registerAppHttpLinkStateAccessor(useAppStore.getState)
  registerHttpLinkStoreAccessor(useAppStore.getState)
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: reaching it at all fails the test.
  registerWorkspaceHttpLinkBrowserOpener(openInOrca as never)
  const worktree = { id: 'repo::/repo', repoId: 'repo', path: '/repo' }
  state({
    settings: { openLinksInApp: true },
    repos: [{ id: 'repo', path: '/repo', connectionId: null }],
    worktreesByRepo: { repo: [worktree] },
    activeWorktreeId: worktree.id
  })
  openCodexAccessTokenPage()
  expect(openInOrca).not.toHaveBeenCalled()
  expect(openUrl).toHaveBeenCalledWith(CODEX_ACCESS_TOKEN_PAGE_URL)
})
