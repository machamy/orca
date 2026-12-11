import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../../shared/worktree/types'
import { isProjectFolderRow } from '../../../../../../shared/worktree/visibility/ownership'
import { isFolderWorkspaceDelete } from './delete-worktree-dialog-copy'

/** Fork: what a one-row delete would remove. A batch delete has no single target. */
export function getDeleteDialogRowKind(
  repoMap: ReadonlyMap<string, Repo>,
  target: Worktree | null
): { isFolderWorkspaceDelete: boolean; isMainWorktree: boolean } {
  return {
    isFolderWorkspaceDelete: isFolderWorkspaceDelete(repoMap, target),
    // Git cannot remove the checkout at the repo path, linked or not; block it before the force-delete dead end.
    isMainWorktree: target != null && isProjectFolderRow(target, repoMap.get(target.repoId))
  }
}
