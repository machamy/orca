import type { Repo } from '../repository/repo-types'
import { getRepoExecutionHostId } from '../execution-host/execution-host'

type OwnerRepoParts = Pick<Repo, 'id' | 'connectionId' | 'executionHostId'>

/**
 * The repo record that owns a worktree folder action. A host stamp must match
 * exactly; an unstamped caller gets the only same-id record or nothing, never a
 * same-id twin picked by which host is focused.
 */
export function findWorktreeFolderOwnerRepo<T extends OwnerRepoParts>(
  repos: readonly T[],
  repoId: string,
  hostId: string | null | undefined
): T | null {
  const matching = repos.filter((repo) => repo.id === repoId)
  if (hostId) {
    return matching.find((repo) => getRepoExecutionHostId(repo) === hostId) ?? null
  }
  return matching.length === 1 ? matching[0] : null
}
