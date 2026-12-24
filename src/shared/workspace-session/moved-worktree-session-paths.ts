import { rebasePathInsideRoot } from '../file-access/cross-platform-path'
import { worktreeWorkspaceKey } from '../workspace/identity/workspace-scope'
import { splitWorktreeIdForFilesystem } from '../worktree/id'
import type { WorkspaceSessionState } from './workspace-session-state-types'

/** Moves the absolute paths a session saves for a renamed worktree into its new folder; left alone,
 *  a restart opens those tabs and files at the old one. */
export function withMovedWorktreePaths(
  session: WorkspaceSessionState,
  oldWorktreeId: string,
  newWorktreeId: string
): WorkspaceSessionState {
  const oldRoot = splitWorktreeIdForFilesystem(oldWorktreeId)?.worktreePath
  const newRoot = splitWorktreeIdForFilesystem(newWorktreeId)?.worktreePath
  if (!oldRoot || !newRoot) {
    return session
  }
  const rebase = (path: string): string => rebasePathInsideRoot(path, oldRoot, newRoot) ?? path
  const next = { ...session }
  for (const key of [newWorktreeId, worktreeWorkspaceKey(newWorktreeId)]) {
    const tabs = next.tabsByWorktree?.[key]
    if (tabs) {
      next.tabsByWorktree = {
        ...next.tabsByWorktree,
        [key]: tabs.map((tab) =>
          tab.startupCwd ? { ...tab, startupCwd: rebase(tab.startupCwd) } : tab
        )
      }
    }
    const files = next.openFilesByWorktree?.[key]
    if (files) {
      next.openFilesByWorktree = {
        ...next.openFilesByWorktree,
        [key]: files.map((file) => ({ ...file, filePath: rebase(file.filePath) }))
      }
    }
    // File ids derive from file paths.
    const activeFileId = next.activeFileIdByWorktree?.[key]
    if (activeFileId) {
      next.activeFileIdByWorktree = { ...next.activeFileIdByWorktree, [key]: rebase(activeFileId) }
    }
  }
  return next
}
