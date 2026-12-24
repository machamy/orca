import { beforeEach, describe, expect, it, vi } from 'vitest'
import { retryBrowserTabLoad } from './retry-browser-page-load'
import { ORCA_BROWSER_BLANK_URL } from '../../../../../shared/browser/browser-blank-page'
import { browserPageFixture } from './browser-page.test-fixture'
import type { BrowserPage as BrowserPageState } from '../../../../../shared/browser/workspaces/browser-workspace-types'

type PathStat = { isDirectory: boolean; escapesWorktree: boolean }

const statUserOpenedPath = vi.fn(async (..._args: unknown[]): Promise<PathStat> => ({
  isDirectory: false,
  escapesWorktree: false
}))
const openFile = vi.fn()
const setBrowserPageUrl = vi.fn()

let browserPagesByWorkspace: Record<string, BrowserPageState[]> = {}

vi.mock('@/lib/files/access/user-opened-local-path', () => ({
  statUserOpenedPath: (...args: unknown[]) => statUserOpenedPath(...args)
}))

vi.mock('@/lib/files/access/file-owner-runtime-target', () => ({
  requireRuntimeTargetForFileOwner: (
    _state: unknown,
    _worktreeId: unknown,
    runtimeEnvironmentId: string | null | undefined
  ) =>
    runtimeEnvironmentId
      ? { kind: 'environment', environmentId: runtimeEnvironmentId }
      : { kind: 'local' }
}))

vi.mock('@/store', () => ({
  useAppStore: {
    getState: () => ({
      settings: {},
      activeWorktreeId: 'wt-1',
      activeTabTypeByWorktree: { 'wt-1': 'browser' },
      activeBrowserTabIdByWorktree: { 'wt-1': 'workspace-1' },
      allWorktrees: () => [{ id: 'wt-1', path: '/workspace/sample-project' }],
      ensureWorktreeRootGroup: () => 'group-1',
      browserPagesByWorkspace,
      // Owner-resolution slices: the handoff gate resolves the FILE's owner from these.
      repos: [{ id: 'wt-1', path: '/workspace/sample-project' }],
      worktreesByRepo: {},
      folderWorkspaces: [],
      projectGroups: [],
      setActiveTabType: vi.fn(),
      openFile,
      setBrowserPageUrl,
      updateBrowserPageState: vi.fn()
    })
  }
}))

function asRetryWebview(webview: {
  src: string
  dataset: Record<string, string>
}): Electron.WebviewTag {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a retry only assigns src and reads dataset on the guest element.
  return webview as unknown as Electron.WebviewTag
}

describe('retryBrowserTabLoad', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    statUserOpenedPath.mockResolvedValue({ isDirectory: false, escapesWorktree: false })
    browserPagesByWorkspace = {}
  })

  it('retries a failed load by assigning the attempted URL instead of reload()', () => {
    const webview = { src: 'chrome-error://chromewebdata/', dataset: {} }
    const onUpdatePageState = vi.fn()
    retryBrowserTabLoad(
      asRetryWebview(webview),
      browserPageFixture({
        id: 'page-1',
        url: 'https://example.com/app',
        loadError: { code: -102, description: 'refused', validatedUrl: 'https://example.com/app' }
      }),
      onUpdatePageState
    )
    expect(onUpdatePageState).toHaveBeenCalledWith('page-1', {
      loading: true,
      title: 'https://example.com/app'
    })
    expect(webview.src).toBe('https://example.com/app')
  })

  it('does nothing when there is no webview', () => {
    const onUpdatePageState = vi.fn()
    retryBrowserTabLoad(
      null,
      browserPageFixture({ id: 'page-1', url: 'https://example.com' }),
      onUpdatePageState
    )
    expect(onUpdatePageState).not.toHaveBeenCalled()
  })

  it('hands a retried markdown document to the editor and parks the page', async () => {
    const retriedPage = browserPageFixture({
      id: 'page-1',
      url: 'file:///workspace/sample-project/docs/guide.md'
    })
    browserPagesByWorkspace = { 'workspace-1': [retriedPage] }
    const webview = { src: 'chrome-error://chromewebdata/', dataset: {} }
    const onUpdatePageState = vi.fn()
    retryBrowserTabLoad(asRetryWebview(webview), retriedPage, onUpdatePageState)

    await vi.waitFor(() => expect(openFile).toHaveBeenCalled())
    // The page is parked blank (store AND guest), never re-navigated to the document.
    expect(setBrowserPageUrl).toHaveBeenCalledWith('page-1', ORCA_BROWSER_BLANK_URL)
    expect(webview.src).toBe(ORCA_BROWSER_BLANK_URL)
  })
})
