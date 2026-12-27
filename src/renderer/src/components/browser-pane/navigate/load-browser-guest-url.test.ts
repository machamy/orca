import { readdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  browserGuestUrlProbeFenceCountForTests,
  invalidateBrowserGuestUrlProbe,
  loadBrowserGuestUrl
} from './load-browser-guest-url'
import { ORCA_BROWSER_BLANK_URL } from '../../../../../shared/browser/browser-blank-page'
import { browserPageFixture, readerOnBrowserPage } from './browser-page.test-fixture'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../../shared/workspace/identity/floating-workspace-id'
import { makeFolderWorkspace } from '../../sidebar/workspace-creation/folder/folder-workspace-composer-submit-fixtures'
import type { BrowserPage as BrowserPageState } from '../../../../../shared/browser/workspaces/browser-workspace-types'
import type { FolderWorkspace } from '../../../../../shared/folder-workspaces/folder-workspace-types'
import type { Repo } from '../../../../../shared/repository/repo-types'

type PathStat = { isDirectory: boolean; escapesWorktree: boolean }

const statUserOpenedPath = vi.fn(async (..._args: unknown[]): Promise<PathStat> => ({
  isDirectory: false,
  escapesWorktree: false
}))
const readRuntimeFilePreview = vi.fn(async (..._args: unknown[]) => ({
  content: '# plain markdown',
  isBinary: false
}))
const getMarkdownRichModeUnsupportedReason = vi.fn((_content: string): string | null => null)
const openFile = vi.fn()
const openMarkdownPreview = vi.fn()
const setActiveTabType = vi.fn()
const setBrowserPageUrl = vi.fn()
const updateBrowserPageState = vi.fn()
// The workspace's inferred owner; null is this app.
let workspaceRuntimeEnvironmentId: string | null = null

let browserPagesByWorkspace: Record<string, BrowserPageState[]> = {}
let repos: Repo[] = []
let folderWorkspaces: FolderWorkspace[] = []
let projectGroups: { id: string }[] = []
let settings: { browserMarkdownEditorHandoff?: boolean; markdownDefaultViewMode?: string } = {}
let reader = readerOnBrowserPage()
const storeListeners = new Set<() => void>()

vi.mock('@/lib/files/access/user-opened-local-path', () => ({
  statUserOpenedPath: (...args: unknown[]) => statUserOpenedPath(...args)
}))

vi.mock('@/runtime/files/reads/runtime-file-read-client', () => ({
  readRuntimeFilePreview: (...args: unknown[]) => readRuntimeFilePreview(...args)
}))

// Echoes the owner the probe picked, so assertions can see which host it targeted.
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

vi.mock('@/lib/workspace/ownership/worktree-runtime-owner', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  runtimeEnvironmentIdOrLocalUnlessTwin: () => workspaceRuntimeEnvironmentId
}))

// Why: the real detector drags TipTap's round-trip editor into a node-env test;
// its behavior is pinned by markdown-rich-mode.test.ts.
vi.mock('@/components/editor/markdown/render-mode/markdown-rich-mode', () => ({
  getMarkdownRichModeUnsupportedReason: (content: string) =>
    getMarkdownRichModeUnsupportedReason(content)
}))

vi.mock('@/store', () => ({
  useAppStore: {
    subscribe: (listener: () => void) => {
      storeListeners.add(listener)
      return () => storeListeners.delete(listener)
    },
    getState: () => ({
      settings,
      allWorktrees: () => [{ id: 'wt-1', path: '/workspace/sample-project' }],
      ensureWorktreeRootGroup: () => 'group-1',
      browserPagesByWorkspace,
      // Owner-resolution slices: the handoff gate resolves the FILE's owner from these.
      repos,
      worktreesByRepo: {},
      folderWorkspaces,
      projectGroups,
      ...reader,
      setActiveTabType,
      openFile,
      openMarkdownPreview,
      setBrowserPageUrl,
      updateBrowserPageState
    })
  }
}))

function page(url: string, id = 'page-1'): BrowserPageState {
  return browserPageFixture({ id, url })
}

function localRepoFixture(overrides: Partial<Repo> = {}): Repo {
  return {
    id: 'wt-1',
    path: '/workspace/sample-project',
    displayName: 'sample-project',
    badgeColor: '#737373',
    addedAt: 0,
    ...overrides
  }
}

const folderWorkspaceFixture = (): FolderWorkspace =>
  makeFolderWorkspace({ id: 'fw-1', projectGroupId: 'pg-1', folderPath: '/workspace' })

function load(url: string, worktreeId = 'wt-1'): { loaded: string[] } {
  const loaded: string[] = []
  loadBrowserGuestUrl({
    url,
    worktreeId,
    browserPageId: 'page-1',
    loadInGuest: (target) => loaded.push(target)
  })
  return { loaded }
}

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0))
  await new Promise((resolve) => setTimeout(resolve, 0))
}

describe('loadBrowserGuestUrl', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    statUserOpenedPath.mockResolvedValue({ isDirectory: false, escapesWorktree: false })
    readRuntimeFilePreview.mockResolvedValue({ content: '# plain markdown', isBinary: false })
    getMarkdownRichModeUnsupportedReason.mockReturnValue(null)
    // The page under test exists by default; individual tests override the URL or close it.
    browserPagesByWorkspace = { 'workspace-1': [page('https://example.com/elsewhere')] }
    repos = [localRepoFixture()]
    folderWorkspaces = []
    projectGroups = []
    settings = {}
    workspaceRuntimeEnvironmentId = null
    reader = readerOnBrowserPage()
    storeListeners.clear()
  })

  it('hands a markdown file:// document to the editor instead of the guest', async () => {
    const { loaded } = load('file:///workspace/sample-project/docs/guide.md')

    await vi.waitFor(() => expect(openFile).toHaveBeenCalled())
    expect(setActiveTabType).toHaveBeenCalledWith('editor', 'wt-1')
    expect(statUserOpenedPath).toHaveBeenCalledWith(
      {
        target: { kind: 'local' },
        worktreeId: 'wt-1',
        worktreePath: '/workspace/sample-project',
        connectionId: undefined
      },
      '/workspace/sample-project/docs/guide.md'
    )
    expect(openFile).toHaveBeenCalledWith(
      {
        filePath: '/workspace/sample-project/docs/guide.md',
        relativePath: 'docs/guide.md',
        worktreeId: 'wt-1',
        // Why: 'markdown' + 'edit' is what makes the editor default to the rich view.
        language: 'markdown',
        mode: 'edit',
        // Explicit null: the probe verified the CLIENT-LOCAL owner.
        runtimeEnvironmentId: null
      },
      { preview: false, targetGroupId: 'group-1' }
    )
    expect(loaded).toEqual([])
  })

  it('still hands file:// notebooks to the editor', async () => {
    const { loaded } = load('file:///workspace/sample-project/analysis.ipynb')

    await vi.waitFor(() => expect(openFile).toHaveBeenCalled())
    expect(openFile).toHaveBeenCalledWith(
      expect.objectContaining({
        filePath: '/workspace/sample-project/analysis.ipynb',
        language: 'notebook'
      }),
      expect.anything()
    )
    expect(loaded).toEqual([])
  })

  it('lands rich-unsupported markdown on the rendered preview, source one click below', async () => {
    settings = { markdownDefaultViewMode: 'rich' }
    readRuntimeFilePreview.mockResolvedValue({
      content: '# Doc\n\n<Component prop="x" />',
      isBinary: false
    })
    getMarkdownRichModeUnsupportedReason.mockReturnValue('unsupported: HTML, JSX, or MDX')

    const { loaded } = load('file:///workspace/sample-project/docs/guide.mdx')

    await vi.waitFor(() => expect(openMarkdownPreview).toHaveBeenCalled())
    expect(openFile).toHaveBeenCalledWith(
      expect.objectContaining({
        filePath: '/workspace/sample-project/docs/guide.mdx',
        language: 'markdown',
        mode: 'edit'
      }),
      { preview: false, targetGroupId: 'group-1' }
    )
    expect(openMarkdownPreview).toHaveBeenCalledWith(
      {
        filePath: '/workspace/sample-project/docs/guide.mdx',
        relativePath: 'docs/guide.mdx',
        worktreeId: 'wt-1',
        language: 'markdown',
        runtimeEnvironmentId: null
      },
      { targetGroupId: 'group-1' }
    )
    // The preview anchors to the edit tab, so the edit tab must exist first.
    expect(openFile.mock.invocationCallOrder[0]).toBeLessThan(
      openMarkdownPreview.mock.invocationCallOrder[0]
    )
    expect(loaded).toEqual([])
  })

  it('keeps the plain edit landing for markdown the rich editor supports', async () => {
    readRuntimeFilePreview.mockResolvedValue({
      content: '# Doc\n\n<details><summary>ok</summary>body</details>',
      isBinary: false
    })
    getMarkdownRichModeUnsupportedReason.mockReturnValue(null)

    load('file:///workspace/sample-project/docs/guide.md')

    await vi.waitFor(() => expect(openFile).toHaveBeenCalled())
    expect(openMarkdownPreview).not.toHaveBeenCalled()
  })

  it('reads the preview probe through the same ownership context as the stat probe', async () => {
    settings = { markdownDefaultViewMode: 'rich' }
    getMarkdownRichModeUnsupportedReason.mockReturnValue('unsupported')

    load('file:///workspace/sample-project/docs/guide.md')

    await vi.waitFor(() => expect(openMarkdownPreview).toHaveBeenCalled())
    expect(readRuntimeFilePreview).toHaveBeenCalledWith(
      expect.objectContaining({ worktreePath: '/workspace/sample-project' }),
      '/workspace/sample-project/docs/guide.md'
    )
  })

  it('does not read content for notebook handoffs', async () => {
    load('file:///workspace/sample-project/analysis.ipynb')

    await vi.waitFor(() => expect(openFile).toHaveBeenCalled())
    expect(readRuntimeFilePreview).not.toHaveBeenCalled()
    expect(openMarkdownPreview).not.toHaveBeenCalled()
  })

  it('keeps the handoff when the preview content read fails', async () => {
    readRuntimeFilePreview.mockRejectedValue(new Error('read failed'))

    const { loaded } = load('file:///workspace/sample-project/docs/guide.md')

    await vi.waitFor(() => expect(openFile).toHaveBeenCalled())
    expect(openMarkdownPreview).not.toHaveBeenCalled()
    expect(loaded).toEqual([])
  })

  it('loads markdown raw in the guest when the handoff setting is off', async () => {
    settings = { browserMarkdownEditorHandoff: false }

    const { loaded } = load('file:///workspace/sample-project/docs/guide.md')

    // Upstream behavior: no probe at all, the guest paints the raw source.
    expect(loaded).toEqual(['file:///workspace/sample-project/docs/guide.md'])
    await settle()
    expect(statUserOpenedPath).not.toHaveBeenCalled()
    expect(openFile).not.toHaveBeenCalled()
  })

  it('keeps the upstream notebook handoff when the markdown handoff is off', async () => {
    settings = { browserMarkdownEditorHandoff: false }

    const { loaded } = load('file:///workspace/sample-project/analysis.ipynb')

    await vi.waitFor(() => expect(openFile).toHaveBeenCalled())
    expect(openFile).toHaveBeenCalledWith(
      expect.objectContaining({ language: 'notebook' }),
      expect.anything()
    )
    expect(loaded).toEqual([])
  })

  it('loads non-markdown file:// documents and http(s) URLs in the guest', () => {
    expect(load('file:///workspace/sample-project/notes.txt').loaded).toEqual([
      'file:///workspace/sample-project/notes.txt'
    ])
    expect(load('https://example.com/README.md').loaded).toEqual(['https://example.com/README.md'])
    expect(openFile).not.toHaveBeenCalled()
  })

  it('leaves markdown to the guest on a connection-backed workspace', async () => {
    repos = [localRepoFixture({ connectionId: 'conn-1' })]
    const { loaded } = load('file:///workspace/sample-project/docs/guide.md')

    await vi.waitFor(() =>
      expect(loaded).toEqual(['file:///workspace/sample-project/docs/guide.md'])
    )
    expect(openFile).not.toHaveBeenCalled()
    expect(statUserOpenedPath).not.toHaveBeenCalled()
  })

  it('resolves the owner per FILE in a mixed local/SSH folder workspace', async () => {
    // Fix 2: a workspace-level owner check saw "mixed" and refused every handoff,
    // including files a local editor could open.
    folderWorkspaces = [folderWorkspaceFixture()]
    projectGroups = [{ id: 'pg-1' }]
    repos = [
      localRepoFixture({ id: 'repo-local' }),
      localRepoFixture({
        id: 'repo-ssh',
        path: '/workspace/remote-project',
        connectionId: 'conn-9'
      })
    ]
    reader = readerOnBrowserPage({ worktreeId: 'folder:fw-1' })

    const local = load('file:///workspace/sample-project/docs/guide.md', 'folder:fw-1')
    await vi.waitFor(() => expect(openFile).toHaveBeenCalled())
    expect(local.loaded).toEqual([])

    openFile.mockClear()
    const remote = load('file:///workspace/remote-project/docs/guide.md', 'folder:fw-1')
    await vi.waitFor(() =>
      expect(remote.loaded).toEqual(['file:///workspace/remote-project/docs/guide.md'])
    )
    expect(openFile).not.toHaveBeenCalled()
  })

  it('builds the probe context from the folder-workspace root, not the git worktree list', async () => {
    folderWorkspaces = [folderWorkspaceFixture()]
    projectGroups = [{ id: 'pg-1' }]
    repos = [localRepoFixture({ id: 'repo-local' })]
    reader = readerOnBrowserPage({ worktreeId: 'folder:fw-1' })

    load('file:///workspace/sample-project/docs/guide.md', 'folder:fw-1')

    await vi.waitFor(() => expect(openFile).toHaveBeenCalled())
    expect(statUserOpenedPath).toHaveBeenCalledWith(
      expect.objectContaining({ worktreePath: '/workspace' }),
      '/workspace/sample-project/docs/guide.md'
    )
    expect(openFile).toHaveBeenCalledWith(
      expect.objectContaining({ relativePath: 'sample-project/docs/guide.md' }),
      expect.anything()
    )
  })

  it('probes a client-local fallback page against the local host, not the workspace runtime', async () => {
    settings = { markdownDefaultViewMode: 'rich' }
    // A runtime-owned workspace can still host client-local browser pages; their
    // file:// documents live on the client disk, so the probe must stay local.
    workspaceRuntimeEnvironmentId = 'env-9'
    browserPagesByWorkspace = {
      'workspace-1': [
        browserPageFixture({
          id: 'page-1',
          url: 'https://example.com/elsewhere',
          browserRuntimeEnvironmentId: null
        })
      ]
    }

    const { loaded } = load('file:///workspace/sample-project/docs/guide.md')

    await vi.waitFor(() => expect(openFile).toHaveBeenCalled())
    expect(statUserOpenedPath).toHaveBeenCalledWith(
      expect.objectContaining({ target: { kind: 'local' } }),
      '/workspace/sample-project/docs/guide.md'
    )
    // The rendered-preview probe must read through the same client-local owner.
    expect(readRuntimeFilePreview).toHaveBeenCalledWith(
      expect.objectContaining({ target: { kind: 'local' } }),
      '/workspace/sample-project/docs/guide.md'
    )
    // The probe's verified owner must reach the editor too: without an explicit
    // null the editor would re-resolve the same path against the workspace's
    // runtime host, opening a file the probe never authorized there.
    expect(openFile).toHaveBeenCalledWith(
      expect.objectContaining({ runtimeEnvironmentId: null }),
      expect.anything()
    )
    expect(loaded).toEqual([])
  })

  it('probes a runtime-owned workspace page against its runtime host', async () => {
    workspaceRuntimeEnvironmentId = 'env-9'

    load('file:///workspace/sample-project/docs/guide.md')

    await vi.waitFor(() => expect(openFile).toHaveBeenCalled())
    expect(statUserOpenedPath).toHaveBeenCalledWith(
      expect.objectContaining({ target: { kind: 'environment', environmentId: 'env-9' } }),
      '/workspace/sample-project/docs/guide.md'
    )
    expect(openFile).toHaveBeenCalledWith(
      expect.objectContaining({ runtimeEnvironmentId: 'env-9' }),
      expect.anything()
    )
  })

  it('keeps the absolute path for a project file that resolves outside the project', async () => {
    statUserOpenedPath.mockResolvedValue({ isDirectory: false, escapesWorktree: true })

    load('file:///workspace/sample-project/docs/guide.md')

    await vi.waitFor(() => expect(openFile).toHaveBeenCalled())
    expect(openFile).toHaveBeenCalledWith(
      expect.objectContaining({ relativePath: '/workspace/sample-project/docs/guide.md' }),
      expect.anything()
    )
  })

  it('falls back to the guest when the markdown path is a directory', async () => {
    statUserOpenedPath.mockResolvedValue({ isDirectory: true, escapesWorktree: false })
    const { loaded } = load('file:///workspace/sample-project/weird.md')

    await vi.waitFor(() => expect(loaded).toEqual(['file:///workspace/sample-project/weird.md']))
    expect(openFile).not.toHaveBeenCalled()
  })

  it('falls back to the guest when the path cannot be authorized', async () => {
    statUserOpenedPath.mockRejectedValueOnce(new Error('denied'))
    const { loaded } = load('file:///workspace/sample-project/docs/guide.md')

    await vi.waitFor(() =>
      expect(loaded).toEqual(['file:///workspace/sample-project/docs/guide.md'])
    )
    expect(openFile).not.toHaveBeenCalled()
  })

  it('parks a page that is still holding the handed-off URL on the blank page', async () => {
    browserPagesByWorkspace = {
      'workspace-1': [page('file:///workspace/sample-project/docs/guide.md')]
    }
    const { loaded } = load('file:///workspace/sample-project/docs/guide.md')

    await vi.waitFor(() => expect(setBrowserPageUrl).toHaveBeenCalled())
    expect(setBrowserPageUrl).toHaveBeenCalledWith('page-1', ORCA_BROWSER_BLANK_URL)
    expect(updateBrowserPageState).toHaveBeenCalledWith('page-1', {
      loading: false,
      loadError: null
    })
    // Fix 3: the persistent guest is driven to blank too, so a remount cannot
    // disagree with the blank store state.
    expect(loaded).toEqual([ORCA_BROWSER_BLANK_URL])
  })

  it('leaves a page that is showing something else untouched', async () => {
    browserPagesByWorkspace = { 'workspace-1': [page('https://example.com/app')] }
    load('file:///workspace/sample-project/docs/guide.md')

    await vi.waitFor(() => expect(openFile).toHaveBeenCalled())
    expect(setBrowserPageUrl).not.toHaveBeenCalled()
  })

  it('does not park a page when the handoff was declined', async () => {
    statUserOpenedPath.mockResolvedValue({ isDirectory: true, escapesWorktree: false })
    browserPagesByWorkspace = {
      'workspace-1': [page('file:///workspace/sample-project/weird.md')]
    }
    const { loaded } = load('file:///workspace/sample-project/weird.md')

    await vi.waitFor(() => expect(loaded).toHaveLength(1))
    expect(setBrowserPageUrl).not.toHaveBeenCalled()
  })

  it('drops a stale probe superseded by a newer navigation on the same page', async () => {
    // Fix 1: navigating to B while A.md is mid-probe must not let A's late
    // completion open the editor or park the page under B.
    let releaseStat!: (value: PathStat) => void
    statUserOpenedPath.mockImplementationOnce(
      () => new Promise<PathStat>((resolve) => (releaseStat = resolve))
    )
    const loaded: string[] = []
    const loadInGuest = (target: string): void => {
      loaded.push(target)
    }

    loadBrowserGuestUrl({
      url: 'file:///workspace/sample-project/docs/guide.md',
      worktreeId: 'wt-1',
      browserPageId: 'page-1',
      loadInGuest
    })
    loadBrowserGuestUrl({
      url: 'https://example.com/app',
      worktreeId: 'wt-1',
      browserPageId: 'page-1',
      loadInGuest
    })
    expect(loaded).toEqual(['https://example.com/app'])

    await vi.waitFor(() => expect(releaseStat).toBeTypeOf('function'))
    releaseStat({ isDirectory: false, escapesWorktree: false })
    await settle()

    expect(openFile).not.toHaveBeenCalled()
    expect(setBrowserPageUrl).not.toHaveBeenCalled()
    expect(loaded).toEqual(['https://example.com/app'])
  })

  it('drops a stale probe when a source that bypasses the choke point moved the page', async () => {
    // The agent bridge's CDP goto calls wc.loadURL() directly: no
    // loadBrowserGuestUrl call, and its guest-navigation events can land after
    // the probe already resolved — the store URL is the only trace left.
    let releaseStat!: (value: PathStat) => void
    statUserOpenedPath.mockImplementationOnce(
      () => new Promise<PathStat>((resolve) => (releaseStat = resolve))
    )
    const { loaded } = load('file:///workspace/sample-project/docs/guide.md')

    await vi.waitFor(() => expect(releaseStat).toBeTypeOf('function'))
    browserPagesByWorkspace = { 'workspace-1': [page('https://cdp-target.example/app')] }
    releaseStat({ isDirectory: false, escapesWorktree: false })
    await settle()

    expect(openFile).not.toHaveBeenCalled()
    expect(setActiveTabType).not.toHaveBeenCalled()
    expect(loaded).toEqual([])
  })

  it('does not load a stale declined URL over an unknown-source navigation', async () => {
    // The decline path drives the guest back to the probed URL; after a CDP
    // navigation that would clobber the page the agent just opened.
    let releaseStat!: (value: PathStat) => void
    statUserOpenedPath.mockImplementationOnce(
      () => new Promise<PathStat>((resolve) => (releaseStat = resolve))
    )
    const { loaded } = load('file:///workspace/sample-project/weird.md')

    await vi.waitFor(() => expect(releaseStat).toBeTypeOf('function'))
    browserPagesByWorkspace = { 'workspace-1': [page('https://cdp-target.example/app')] }
    releaseStat({ isDirectory: true, escapesWorktree: false })
    await settle()

    expect(loaded).toEqual([])
  })

  it('does not steal the active surface after a workspace switch mid-probe', async () => {
    // The commit flips the ACTIVE view to the editor; completing worktree A's
    // probe while B is active would convert B's surface to A's file.
    let releaseStat!: (value: PathStat) => void
    statUserOpenedPath.mockImplementationOnce(
      () => new Promise<PathStat>((resolve) => (releaseStat = resolve))
    )
    const { loaded } = load('file:///workspace/sample-project/docs/guide.md')

    await vi.waitFor(() => expect(releaseStat).toBeTypeOf('function'))
    reader.activeWorktreeId = 'wt-2'
    releaseStat({ isDirectory: false, escapesWorktree: false })
    await settle()

    expect(openFile).not.toHaveBeenCalled()
    expect(setActiveTabType).not.toHaveBeenCalled()
    // The defer falls back to the decline path: the guest loads the probed URL
    // (raw render in the background tab), so guest and store agree — a bare
    // return left the store on the markdown URL over a guest that never moved.
    expect(loaded).toEqual(['file:///workspace/sample-project/docs/guide.md'])
    // Decline, not handoff: the page must not be parked on the blank URL.
    expect(setBrowserPageUrl).not.toHaveBeenCalled()
  })

  describe('a page the reader is not on', () => {
    const URL = 'file:///workspace/sample-project/docs/guide.md'
    const inTerminal = {
      ...readerOnBrowserPage(),
      groupsByWorktree: { 'wt-1': [{ id: 'group-1', activeTabId: 'terminal-tab' }] }
    }

    function readerGoesTo(place: typeof reader): void {
      reader = place
      for (const listener of storeListeners) {
        listener()
      }
    }

    beforeEach(() => {
      browserPagesByWorkspace = { 'workspace-1': [page(URL)] }
    })

    it.each([
      ['in a terminal of the same group', inTerminal],
      [
        'in the other half of a split',
        {
          ...readerOnBrowserPage(),
          activeGroupIdByWorktree: { 'wt-1': 'group-2' },
          groupsByWorktree: {
            'wt-1': [
              { id: 'group-1', activeTabId: 'browser-tab' },
              { id: 'group-2', activeTabId: 'terminal-tab' }
            ]
          }
        }
      ],
      ['on another page of the same browser tab', readerOnBrowserPage({ pageId: 'page-2' })],
      ['in another workspace', { ...readerOnBrowserPage(), activeWorktreeId: 'wt-2' }]
    ])('opens in the editor only once the reader, %s, comes to it', async (_place, elsewhere) => {
      reader = elsewhere
      const { loaded } = load(URL)
      await settle()

      expect(loaded).toEqual([URL])
      expect(openFile).not.toHaveBeenCalled()
      expect(setActiveTabType).not.toHaveBeenCalled()

      readerGoesTo(readerOnBrowserPage())
      await settle()

      expect(openFile).toHaveBeenCalledOnce()
      expect(setBrowserPageUrl).toHaveBeenCalledWith('page-1', ORCA_BROWSER_BLANK_URL)
      expect(storeListeners.size).toBe(0)
    })

    it.each([
      ['shows another address', [page('https://example.com/')]],
      ['is closed', []]
    ])('is forgotten once it %s', async (_change, pages) => {
      reader = inTerminal
      load(URL)
      await settle()

      browserPagesByWorkspace = { 'workspace-1': pages }
      readerGoesTo(readerOnBrowserPage())
      await settle()

      expect(openFile).not.toHaveBeenCalled()
      expect(storeListeners.size).toBe(0)
    })

    it('waits once however often it loads', async () => {
      reader = inTerminal
      load(URL)
      await settle()
      load(URL)
      await settle()

      expect(storeListeners.size).toBe(1)
    })
  })

  it('follows the floating panel whichever workspace is active', async () => {
    reader = {
      ...readerOnBrowserPage({ worktreeId: FLOATING_TERMINAL_WORKTREE_ID }),
      activeWorktreeId: 'wt-1'
    }

    const { loaded } = load(
      'file:///workspace/sample-project/docs/guide.md',
      FLOATING_TERMINAL_WORKTREE_ID
    )
    await settle()

    expect(openFile).toHaveBeenCalledOnce()
    expect(loaded).not.toContain('file:///workspace/sample-project/docs/guide.md')
  })

  it('does not grow the fence registry from navigation events on unprobed pages', () => {
    // Every guest navigation calls the invalidator; a page that never ran a
    // probe has nothing to fence, so no entry may be born here.
    const before = browserGuestUrlProbeFenceCountForTests()
    invalidateBrowserGuestUrlProbe('page-that-never-probed-1')
    invalidateBrowserGuestUrlProbe('page-that-never-probed-2')
    expect(browserGuestUrlProbeFenceCountForTests()).toBe(before)
  })

  it('drops fence entries for pages that no longer exist', async () => {
    browserPagesByWorkspace = {
      'workspace-1': [
        page('https://example.com/a', 'page-1'),
        page('https://example.com/b', 'page-2')
      ]
    }
    loadBrowserGuestUrl({
      url: 'https://example.com/next-a',
      worktreeId: 'wt-1',
      browserPageId: 'page-1',
      loadInGuest: () => {}
    })
    loadBrowserGuestUrl({
      url: 'https://example.com/next-b',
      worktreeId: 'wt-1',
      browserPageId: 'page-2',
      loadInGuest: () => {}
    })
    expect(browserGuestUrlProbeFenceCountForTests()).toBeGreaterThanOrEqual(2)

    // page-1 closes; the next load must not keep its fence forever.
    browserPagesByWorkspace = { 'workspace-1': [page('https://example.com/b', 'page-2')] }
    loadBrowserGuestUrl({
      url: 'https://example.com/again',
      worktreeId: 'wt-1',
      browserPageId: 'page-2',
      loadInGuest: () => {}
    })
    expect(browserGuestUrlProbeFenceCountForTests()).toBe(1)
  })

  it('does nothing when the page was closed while the probe ran', async () => {
    // Fix 1: a closed tab must not have its handoff open an editor tab later.
    let releaseStat!: (value: PathStat) => void
    statUserOpenedPath.mockImplementationOnce(
      () => new Promise<PathStat>((resolve) => (releaseStat = resolve))
    )
    const { loaded } = load('file:///workspace/sample-project/docs/guide.md')

    await vi.waitFor(() => expect(releaseStat).toBeTypeOf('function'))
    browserPagesByWorkspace = {}
    releaseStat({ isDirectory: false, escapesWorktree: false })
    await settle()

    expect(openFile).not.toHaveBeenCalled()
    expect(loaded).toEqual([])
  })
})

// Why: the guard only holds while every guest navigation keeps funnelling through this module.
describe('browser pane guest navigation entry points', () => {
  const roots = [
    join(import.meta.dirname, '..'),
    join(import.meta.dirname, '../../../lib/browser/guest')
  ]
  const sources = roots
    .flatMap((root) =>
      readdirSync(root, { recursive: true, encoding: 'utf8' }).map((file) => join(root, file))
    )
    // Extension side panels load their own panel URL, never a page the person navigated to.
    .filter((file) => !/(?:^|[\\/])extension-side-panel[\\/]|\.test\./.test(file))
    .filter((file) => /\.tsx?$/.test(file))
    .map((file) => ({ name: basename(file), text: readFileSync(file, 'utf8') }))
  const namesMatching = (pattern: RegExp): string[] =>
    sources
      .filter(({ text }) => pattern.test(text))
      .map(({ name }) => name)
      .sort()

  it('assigns webview.src only where the editor was offered the address first', () => {
    // Upstream's own two loaders; the wrapper beside each makes the offer.
    const offeredBy: Record<string, string> = {
      'browser-page-deferred-attach.ts': 'browser-page-initial-handoff.ts',
      'browser-page-url-display.ts': 'retry-browser-page-load.ts'
    }
    const assigners = namesMatching(/\bwebview\.src\s*=/)
    expect(assigners).toEqual([
      'browser-page-deferred-attach.ts',
      'browser-page-url-display.ts',
      'navigate-browser-page-url.ts',
      'offer-synced-url-to-editor.ts',
      'use-browser-page-webview-url-sync.ts'
    ])
    const offering = namesMatching(
      /\b(?:offerBrowserUrlToEditor|offerSyncedUrlToEditor|loadBrowserGuestUrl)\(/
    )
    for (const file of assigners) {
      expect(offering).toContain(offeredBy[file] ?? file)
    }
  })

  // A merge that takes upstream's import line back would skip the wrapper without an error.
  it.each([
    {
      name: 'startBrowserPageDeferredAttach',
      upstream: 'browser-page-deferred-attach',
      wrapper: 'browser-page-initial-handoff.ts'
    },
    {
      name: 'retryBrowserTabLoad',
      upstream: 'browser-page-url-display',
      wrapper: 'retry-browser-page-load.ts'
    },
    {
      name: 'createBrowserPageWebviewNavigationHandlers',
      upstream: 'browser-page-webview-navigation-handlers',
      wrapper: 'browser-page-handoff-navigation-handlers.ts'
    }
  ])('reaches $name of $upstream only through $wrapper', ({ name, upstream, wrapper }) => {
    const imports = new RegExp(`import \\{[^}]*\\b${name}\\b[^}]*\\} from '[^']*/${upstream}'`)
    expect(namesMatching(imports)).toEqual([wrapper])
  })
})
