import { detectLanguage } from '../../../../../shared/editor-language/editor-language-detect'
import { getConnectionIdForFileFromState } from '@/lib/workspace/ownership/connection-owner-resolution'
import { toWorktreeRelativePath } from '../../../../../shared/terminal/links/terminal-links'
import { worktreeHostFoldsUnicodeSpellings } from '@/runtime/hosts/platform/worktree-host-folds-unicode-spellings'
import { runtimeEnvironmentIdOrLocalUnlessTwin } from '@/lib/workspace/ownership/worktree-runtime-owner'
import { canOpenMarkdownPreview } from '@/components/editor/view-mode/markdown-preview-controls'
import { useAppStore } from '@/store'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'
import { readRuntimeFilePreview } from '@/runtime/files/reads/runtime-file-read-client'
import type { RuntimeFileOperationArgs } from '@/runtime/files/runtime-file-client-types'
import { statUserOpenedPath } from '@/lib/files/access/user-opened-local-path'
import { requireRuntimeTargetForFileOwner } from '@/lib/files/access/file-owner-runtime-target'
import { normalizeBrowserNavigationUrl } from '../../../../../shared/browser/navigation/browser-url'
import { normalizeMarkdownDefaultViewMode } from '../../../../../shared/editor/markdown/markdown-default-view-mode'
import { ORCA_BROWSER_BLANK_URL } from '../../../../../shared/browser/browser-blank-page'
import type { BrowserPage } from '../../../../../shared/browser/workspaces/browser-workspace-types'
import { parseWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'
import { getBrowserPageRuntimeEnvironmentId } from '../../../../../shared/browser/browser-page-runtime-owner'
import {
  getEditorRenderedPathFromBrowserUrl,
  isBrowserMarkdownEditorHandoffEnabled
} from '../describe-page/editor-rendered-browser-url'
import {
  isWorkspaceShown,
  readerIsOnBrowserPage,
  watchBrowserPageReader
} from './browser-page-reader'

export type LoadBrowserGuestUrlArgs = {
  url: string
  worktreeId: string
  browserPageId: string
  loadInGuest: (url: string) => void
}

// Latest-request fence: the authorize+stat probe is async, and a stale completion
// must never steal focus into the editor or park the page under a newer URL.
const requestSequenceByPage = new Map<string, number>()
// Globally monotonic so a fence pruned and re-created (closed page id revived
// from recently-closed) can never hand a stale probe a matching id.
let nextProbeRequestId = 1

// Why: a guest-originated navigation (link click in the still-visible old page)
// supersedes an in-flight handoff probe the same as a host-driven load would.
// A page with no fence has no probe to supersede — creating one would leak an
// entry per page for every ordinary navigation.
export function invalidateBrowserGuestUrlProbe(browserPageId: string): void {
  if (requestSequenceByPage.has(browserPageId)) {
    requestSequenceByPage.set(browserPageId, nextProbeRequestId++)
  }
}

/** Test seam: the fence registry must stay bounded by the live pages. */
export function browserGuestUrlProbeFenceCountForTests(): number {
  return requestSequenceByPage.size
}

type AppStoreState = ReturnType<typeof useAppStore.getState>

const readerWaitByPage = new Map<string, () => void>()

function stopWaitingForReader(browserPageId: string): void {
  readerWaitByPage.get(browserPageId)?.()
  readerWaitByPage.delete(browserPageId)
}

function offerWhenReaderComes(url: string, worktreeId: string, browserPageId: string): void {
  const stop = watchBrowserPageReader(() => {
    const page = findBrowserPage(useAppStore.getState(), browserPageId)
    if (!page || normalizeForComparison(page.url) !== normalizeForComparison(url)) {
      stopWaitingForReader(browserPageId)
    } else if (readerIsOnBrowserPage(worktreeId, page)) {
      // The raw text is loaded already, and the URL sync blanks the guest of a page taken over.
      offerBrowserUrlToEditor(url, worktreeId, browserPageId, () => {})
    }
  })
  readerWaitByPage.set(browserPageId, stop)
}

// Why: closed pages otherwise keep their fence forever; ids of live pages (and
// the page being loaded) stay, so in-flight probes still compare correctly.
function pruneClosedPageFences(store: AppStoreState, keepPageId: string): void {
  if (requestSequenceByPage.size === 0) {
    return
  }
  const livePageIds = new Set(
    Object.values(store.browserPagesByWorkspace ?? {})
      .flat()
      .map((entry) => entry.id)
  )
  for (const pageId of requestSequenceByPage.keys()) {
    if (pageId !== keepPageId && !livePageIds.has(pageId)) {
      requestSequenceByPage.delete(pageId)
    }
  }
}

export function findBrowserPage(
  store: AppStoreState,
  browserPageId: string
): BrowserPage | undefined {
  return Object.values(store.browserPagesByWorkspace ?? {})
    .flat()
    .find((entry) => entry.id === browserPageId)
}

// Why: the workspace can be a folder workspace, whose root never appears in allWorktrees().
function getWorkspaceRootPath(store: AppStoreState, worktreeId: string): string | null {
  const workspaceScope = parseWorkspaceKey(worktreeId)
  if (workspaceScope?.type === 'folder') {
    return (
      selectFolderWorkspaces(store)?.find(
        (workspace) => workspace.id === workspaceScope.folderWorkspaceId
      )?.folderPath ?? null
    )
  }
  return store.allWorktrees().find((worktree) => worktree.id === worktreeId)?.path ?? null
}

/**
 * The single gate in front of every `webview.src` assignment: new-tab load, address bar, store URL
 * sync and retry all ask here first, so no entry point can leave the reader in front of a document
 * Chromium would paint as raw source. True when the editor may take the document; `loadInGuest` then
 * runs later, with the URL the editor declined or with the blank page the tab is parked on.
 */
export function offerBrowserUrlToEditor(
  url: string,
  worktreeId: string,
  browserPageId: string,
  loadInGuest: (url: string) => void
): boolean {
  // Every call supersedes the page's in-flight probe and wait, sync loads included.
  stopWaitingForReader(browserPageId)
  const storeAtLoad = useAppStore.getState()
  pruneClosedPageFences(storeAtLoad, browserPageId)
  const requestId = nextProbeRequestId++
  requestSequenceByPage.set(browserPageId, requestId)

  const editorRenderedPath = getEditorRenderedPathFromBrowserUrl(url, {
    markdownHandoff: isBrowserMarkdownEditorHandoffEnabled(storeAtLoad.settings)
  })
  if (!editorRenderedPath) {
    return false
  }

  void (async () => {
    // Why: a client-local fallback page can live in a runtime-owned workspace;
    // its file:// documents are on the client disk, so its ownership (not the
    // workspace's) picks the probe host.
    const currentStore = useAppStore.getState()
    const inferredRuntimeEnvironmentId = runtimeEnvironmentIdOrLocalUnlessTwin(
      currentStore,
      worktreeId
    )
    const currentPage = findBrowserPage(currentStore, browserPageId)
    const runtimeEnvironmentId = currentPage
      ? getBrowserPageRuntimeEnvironmentId(currentPage, inferredRuntimeEnvironmentId)
      : inferredRuntimeEnvironmentId
    const pageUrlAtProbeStart = currentPage ? normalizeForComparison(currentPage.url) : null
    const commitHandoff = await probeBrowserPathHandoff(
      editorRenderedPath,
      worktreeId,
      runtimeEnvironmentId
    )
    if (requestSequenceByPage.get(browserPageId) !== requestId) {
      return
    }
    const pageAtCommit = findBrowserPage(useAppStore.getState(), browserPageId)
    if (!pageAtCommit) {
      requestSequenceByPage.delete(browserPageId)
      return
    }
    // Why: CDP/agent loads call wc.loadURL() past the choke point, and their
    // guest events can land after the probe resolved — a store URL that moved
    // to something new means an unknown navigation source owns the page now.
    const pageUrlAtCommit = normalizeForComparison(pageAtCommit.url)
    if (
      pageUrlAtCommit !== normalizeForComparison(url) &&
      pageUrlAtCommit !== pageUrlAtProbeStart
    ) {
      return
    }
    if (!commitHandoff) {
      loadInGuest(url)
      return
    }
    // Why: the commit flips the ACTIVE surface to the editor, so a page nobody is
    // on shows its raw text until the reader comes to it.
    if (!readerIsOnBrowserPage(worktreeId, pageAtCommit)) {
      loadInGuest(url)
      offerWhenReaderComes(url, worktreeId, browserPageId)
      return
    }
    commitHandoff()
    parkHandedOffBrowserPage(browserPageId, url, loadInGuest)
  })()
  return true
}

export function loadBrowserGuestUrl({
  url,
  worktreeId,
  browserPageId,
  loadInGuest
}: LoadBrowserGuestUrlArgs): void {
  if (!offerBrowserUrlToEditor(url, worktreeId, browserPageId, loadInGuest)) {
    loadInGuest(url)
  }
}

/**
 * The async probe half of a handoff: decides whether the local editor can own
 * the document, without side effects on tabs or focus. Returns the commit step
 * (openFile + tab switch) so callers can fence stale completions before it runs.
 */
async function probeBrowserPathHandoff(
  editorRenderedPath: string,
  worktreeId: string,
  runtimeEnvironmentId: string | null
): Promise<(() => void) | null> {
  const store = useAppStore.getState()
  try {
    // Why: per-FILE owner, not per-workspace — a mixed local/SSH folder workspace
    // must still hand off its locally-owned documents. Only a known-local owner
    // (null) qualifies; undefined means "cannot tell" and stays in the guest.
    if (getConnectionIdForFileFromState(store, worktreeId, editorRenderedPath) !== null) {
      return null
    }
    const workspaceRootPath = getWorkspaceRootPath(store, worktreeId)
    const fileContext: RuntimeFileOperationArgs = {
      target: requireRuntimeTargetForFileOwner(store, worktreeId, runtimeEnvironmentId),
      worktreeId,
      worktreePath: workspaceRootPath ?? undefined,
      connectionId: undefined
    }
    const stat = await statUserOpenedPath(fileContext, editorRenderedPath)
    if (stat.isDirectory) {
      return null
    }

    let relativePath = editorRenderedPath
    // Why: a link out of the project keeps its absolute path, so it reads as user-named.
    if (workspaceRootPath && !stat.escapesWorktree) {
      relativePath =
        toWorktreeRelativePath(editorRenderedPath, workspaceRootPath, {
          foldUnicode: worktreeHostFoldsUnicodeSpellings(worktreeId, workspaceRootPath)
        }) ?? editorRenderedPath
    }

    // Why: the handoff serves reader intent — markdown whose rich view would
    // fall back to raw source (HTML/JSX/MDX, reference links, footnotes) must
    // land rendered. Decide in the async half so the commit stays synchronous.
    const language = detectLanguage(editorRenderedPath)
    const openRenderedPreview =
      normalizeMarkdownDefaultViewMode(store.settings?.markdownDefaultViewMode) !== 'preview' &&
      canOpenMarkdownPreview({ language, mode: 'edit' }) &&
      (await handedOffMarkdownLandsInSource(fileContext, editorRenderedPath))

    return () => {
      const current = useAppStore.getState()
      // Why: Chromium renders file:// notebooks as raw JSON and markdown as raw source; edit mode
      // defaults both to the editor's rich view.
      current.setActiveTabType('editor', worktreeId)
      const targetGroupId = current.ensureWorktreeRootGroup(worktreeId)
      current.openFile(
        {
          filePath: editorRenderedPath,
          relativePath,
          worktreeId,
          language,
          mode: 'edit',
          // Why: pin the owner the probe verified — explicit null keeps the
          // editor from re-resolving the path against the workspace's runtime.
          runtimeEnvironmentId
        },
        { preview: false, targetGroupId }
      )
      if (openRenderedPreview) {
        // Anchored to the edit tab just opened, so source stays one click away.
        current.openMarkdownPreview(
          {
            filePath: editorRenderedPath,
            relativePath,
            worktreeId,
            language,
            runtimeEnvironmentId
          },
          { targetGroupId }
        )
      }
    }
  } catch {
    return null
  }
}

// Why: one extra content read, markdown handoffs only, through the ownership
// context the probe already resolved (remote runtime files stay remote-read).
async function handedOffMarkdownLandsInSource(
  fileContext: RuntimeFileOperationArgs,
  filePath: string
): Promise<boolean> {
  try {
    const preview = await readRuntimeFilePreview(fileContext, filePath)
    if (preview.isBinary) {
      return false
    }
    // Dynamic import keeps TipTap's round-trip checker out of the browser-pane chunk.
    const { getMarkdownRichModeUnsupportedMessage } =
      await import('@/components/editor/markdown/render-mode/markdown-rich-mode')
    return getMarkdownRichModeUnsupportedMessage(preview.content) !== null
  } catch {
    // A failed read downgrades only the landing view, never the handoff itself.
    return false
  }
}

// Why: exported so entry points that create their own tab can hand off before creating one.
export async function openBrowserPathInEditor(
  editorRenderedPath: string,
  worktreeId: string
): Promise<boolean> {
  const commitHandoff = await probeBrowserPathHandoff(
    editorRenderedPath,
    worktreeId,
    runtimeEnvironmentIdOrLocalUnlessTwin(useAppStore.getState(), worktreeId)
  )
  if (!commitHandoff) {
    return false
  }
  // Same fence as the choke point: the commit flips the ACTIVE surface, so a
  // probe finishing after a workspace switch must not convert the new
  // workspace's view. Declining routes the caller to its browser-tab fallback
  // in the ORIGINAL worktree (tab activation there is already workspace-local),
  // and returning to that workspace offers the document again.
  if (!isWorkspaceShown(worktreeId)) {
    return false
  }
  commitHandoff()
  return true
}

// Why: a page still holding the handed-off URL would re-run the handoff on every remount and could be
// restored as a stale tab, so park it on the blank page once the editor owns the document.
function parkHandedOffBrowserPage(
  browserPageId: string,
  handedOffUrl: string,
  loadInGuest: (url: string) => void
): void {
  const store = useAppStore.getState()
  const page = findBrowserPage(store, browserPageId)
  if (!page || normalizeForComparison(page.url) !== normalizeForComparison(handedOffUrl)) {
    return
  }
  store.setBrowserPageUrl(browserPageId, ORCA_BROWSER_BLANK_URL)
  store.updateBrowserPageState(browserPageId, { loading: false, loadError: null })
  // The persistent guest still holds the handed-off document; left there, a
  // remount would show it while the store says blank.
  loadInGuest(ORCA_BROWSER_BLANK_URL)
}

function normalizeForComparison(url: string): string {
  return normalizeBrowserNavigationUrl(url) ?? url
}
