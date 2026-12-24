import { rebasePathInsideRoot } from '../../../../../../shared/file-access/cross-platform-path'
import { splitWorktreeIdForFilesystem } from '../../../../../../shared/worktree/id'
import { replaceTabBuckets } from '../../../record-transitions/keyed-record-transitions'
import type { AppState } from '../../../types'
import { buildWorktreeRenameState as buildRenameState } from './worktree-identity-rename-state'

/** Upstream's rename patch, plus the absolute paths and live agent rows it leaves at the old folder. */
export function buildWorktreeRenameState(
  s: AppState,
  oldWorktreeId: string,
  newWorktreeId: string
): Partial<AppState> {
  const patch = buildRenameState(s, oldWorktreeId, newWorktreeId)
  if (oldWorktreeId === newWorktreeId) {
    return patch
  }
  const oldRoot = splitWorktreeIdForFilesystem(oldWorktreeId)?.worktreePath
  const newRoot = splitWorktreeIdForFilesystem(newWorktreeId)?.worktreePath
  const rebase = (path: string): string =>
    (oldRoot && newRoot && rebasePathInsideRoot(path, oldRoot, newRoot)) || path
  const expanded = patch.expandedDirs?.[newWorktreeId]
  const closedEditors = patch.recentlyClosedEditorTabsByWorktree?.[newWorktreeId]
  return {
    ...patch,
    ...rekeyAgentStatusWorktree(s, oldWorktreeId, newWorktreeId),
    ...withMovedStartupCwds(s, patch, oldWorktreeId, newWorktreeId, rebase),
    // Unmapped, the file tree renders fully collapsed.
    ...(expanded
      ? {
          expandedDirs: {
            ...patch.expandedDirs,
            [newWorktreeId]: new Set([...expanded].map(rebase))
          }
        }
      : {}),
    // Reopening a closed tab loads its saved path as is.
    ...(closedEditors
      ? {
          recentlyClosedEditorTabsByWorktree: {
            ...patch.recentlyClosedEditorTabsByWorktree,
            [newWorktreeId]: closedEditors.map((file) => ({
              ...file,
              filePath: rebase(file.filePath)
            }))
          }
        }
      : {})
  }
}

function withMovedStartupCwds(
  s: AppState,
  patch: Partial<AppState>,
  oldWorktreeId: string,
  newWorktreeId: string,
  rebase: (path: string) => string
): Partial<AppState> {
  const tabs = patch.tabsByWorktree?.[newWorktreeId]
  if (!tabs?.some((tab) => tab.startupCwd)) {
    return {}
  }
  // Built from the published map, so its change record stays one step long.
  const tabsByWorktree = replaceTabBuckets(s.tabsByWorktree, [
    [
      newWorktreeId,
      tabs.map((tab) => (tab.startupCwd ? { ...tab, startupCwd: rebase(tab.startupCwd) } : tab))
    ],
    [oldWorktreeId, null]
  ])
  return { tabsByWorktree }
}

/** Live agent rows find their workspace by id when the tab lookup misses. */
function rekeyAgentStatusWorktree(
  s: AppState,
  oldWorktreeId: string,
  newWorktreeId: string
): Partial<AppState> {
  const moved = [...s.agentStatusByPaneKey]
    .filter(([, entry]) => entry.worktreeId === oldWorktreeId)
    .map(([paneKey, entry]) => [paneKey, { ...entry, worktreeId: newWorktreeId }] as const)
  if (moved.length === 0) {
    return {}
  }
  return {
    agentStatusByPaneKey: s.agentStatusByPaneKey.replace(moved),
    agentStatusEpoch: s.agentStatusEpoch + 1
  }
}
