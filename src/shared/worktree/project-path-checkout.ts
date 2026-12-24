import type { Repo } from '../repository/repo-types'
import { isFolderRepo } from '../repository/repo-kind'
import type { Worktree } from './types'
import { areRuntimePathsEqual } from './visibility/ownership'

/** Whether a row is the checkout inside the project folder; git may list it as a linked worktree. */
export function isProjectPathCheckout(
  worktree: Pick<Worktree, 'path' | 'isMainWorktree'>,
  repo: Pick<Repo, 'path' | 'kind'> | null | undefined
): boolean {
  if (repo && isFolderRepo(repo)) {
    return false
  }
  return repo?.path && worktree.path
    ? areRuntimePathsEqual(worktree.path, repo.path)
    : worktree.isMainWorktree
}
