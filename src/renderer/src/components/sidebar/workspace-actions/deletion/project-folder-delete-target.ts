import { repoOwnsWorktreeHost } from '@/store/repos/repo-host-identity'
import { getWorktreeOnHostFromState } from '@/store/workspaces/selection/worktree-on-host-selector'
import type { AppState } from '@/store/types'
import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import type { Worktree } from '../../../../../../shared/worktree/types'
import { isProjectPathCheckout } from '../../../../../../shared/worktree/project-path-checkout'

/** Fork: deleting the checkout in the project folder must offer project removal, as for git's main worktree. */
export function getDeleteTargetOnHost(
  state: AppState,
  worktreeId: string,
  hostId: ExecutionHostId | undefined
): Worktree | undefined {
  const worktree = getWorktreeOnHostFromState(state, worktreeId, hostId)
  if (!worktree || worktree.isMainWorktree) {
    return worktree
  }
  const repo = state.repos.find(
    (candidate) => candidate.id === worktree.repoId && repoOwnsWorktreeHost(candidate, worktree)
  )
  return isProjectPathCheckout(worktree, repo) ? { ...worktree, isMainWorktree: true } : worktree
}
