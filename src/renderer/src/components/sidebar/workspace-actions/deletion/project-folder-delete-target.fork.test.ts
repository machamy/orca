import { describe, expect, it } from 'vitest'
import type { AppState } from '@/store/types'
import { getDeleteTargetOnHost } from './project-folder-delete-target'

function stateWith(
  worktree: { path: string; isMainWorktree: boolean },
  repo: { path: string; kind?: 'folder' | 'git' }
): AppState {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the delete target reads only these parts of the store.
  return {
    repos: [{ id: 'repo', displayName: 'Repo', ...repo }],
    settings: null,
    worktreesByRepo: { repo: [{ id: 'repo::row', repoId: 'repo', instanceId: 'i', ...worktree }] }
  } as unknown as AppState
}

const mainFlagFor = (
  worktree: { path: string; isMainWorktree: boolean },
  repo: { path: string; kind?: 'folder' | 'git' }
): boolean | undefined =>
  getDeleteTargetOnHost(stateWith(worktree, repo), 'repo::row', undefined)?.isMainWorktree

describe('delete target in the project folder', () => {
  it('is never offered for deletion, even when git lists it as a linked worktree', () => {
    expect(mainFlagFor({ path: '/code/app', isMainWorktree: false }, { path: '/code/app' })).toBe(
      true
    )
    expect(
      mainFlagFor({ path: 'c:/code/App/', isMainWorktree: false }, { path: 'C:\\code\\app' })
    ).toBe(true)
  })

  it('leaves every other row as git describes it', () => {
    expect(mainFlagFor({ path: '/code/app-2', isMainWorktree: false }, { path: '/code/app' })).toBe(
      false
    )
    expect(mainFlagFor({ path: '/code/app-2', isMainWorktree: true }, { path: '/code/app' })).toBe(
      true
    )
    expect(
      mainFlagFor(
        { path: '/code/app', isMainWorktree: false },
        { path: '/code/app', kind: 'folder' }
      )
    ).toBe(false)
  })
})
