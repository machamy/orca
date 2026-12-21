import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Repo } from '../../shared/repository/repo-types'

const seed = vi.fn()
vi.mock('../unity/unity-project-worktree', () => ({
  autoSeedUnityCacheAfterWorktreeCreate: (args: unknown) => seed(args)
}))

import { autoSeedUnityAfterLocalWorktreeCreate } from './runtime-local-worktree-unity-seed'

const repo: Repo = {
  id: 'repo-1',
  path: '/repos/game',
  displayName: 'game',
  badgeColor: '#000',
  addedAt: 0,
  unityAutoSeedCache: true,
  unityWorktreeTint: undefined,
  unityTintOverrides: { 'feature-a': '#112233' }
}

describe('autoSeedUnityAfterLocalWorktreeCreate', () => {
  beforeEach(() => {
    seed.mockReset()
    seed.mockResolvedValue(undefined)
  })

  it('hands the seeder the repo choice, the tint, and sibling labels without the default checkout', () => {
    const offer = vi.fn()
    autoSeedUnityAfterLocalWorktreeCreate({
      repo,
      worktreePath: '/wt/game/feature-b',
      repoWorktreePaths: ['/repos/game', '/wt/game/feature-a', '/wt/game/feature-b'],
      offer
    })

    expect(seed).toHaveBeenCalledTimes(1)
    expect(seed.mock.calls[0]![0]).toMatchObject({
      sourcePath: '/repos/game',
      worktreePath: '/wt/game/feature-b',
      decision: true,
      tint: true,
      tintOverridesByLabel: { 'feature-a': '#112233' },
      tintSiblingLabels: ['feature-a', 'feature-b'],
      offer
    })
  })

  it('reads an explicit tint opt-out, since undefined means on', () => {
    autoSeedUnityAfterLocalWorktreeCreate({
      repo: { ...repo, unityWorktreeTint: false },
      worktreePath: '/wt/game/x',
      repoWorktreePaths: [],
      offer: vi.fn()
    })
    expect(seed.mock.calls[0]![0]).toMatchObject({ tint: false })
  })
})

/**
 * Why a source census: the seeder kept its own tests through the machamy.9
 * merge while upstream's module split dropped the only call. A green suite with
 * no caller is exactly what this guards against.
 */
describe('worktree create still invokes the Unity auto-seed', () => {
  const createSource = readFileSync(
    join(__dirname, 'workspaces', 'creation', 'workspace-creation.ts'),
    'utf8'
  )
  const hookSource = readFileSync(
    join(__dirname, 'workspaces', 'workspace-creation-unity-seed.ts'),
    'utf8'
  )
  const windowSource = readFileSync(
    join(__dirname, '..', 'window', 'runtime-notifier', 'fork-window-notices.ts'),
    'utf8'
  )

  it('keeps the fork seed link in the create class chain', () => {
    expect(createSource).toContain('extends OrcaRuntimeWithUnitySeedAfterCreate')
    expect(hookSource).toContain("from '../runtime-local-worktree-unity-seed'")
    expect(hookSource).toContain('scheduleUnitySeedAfterLocalWorktreeCreate({')
  })

  it('calls it after a local worktree is materialized', () => {
    const call = 'this.invalidateCachesAndSeedCreatedWorktree(repo, created.path)'
    expect(createSource).toContain(call)
    expect(hookSource).toContain('this.scheduleUnitySeedForCreatedWorktree(repo, worktreePath)')
    // Ordering: the call must sit after materialization, or there is no worktree to seed.
    expect(createSource.indexOf(call)).toBeGreaterThan(
      createSource.indexOf('await createRuntimeLocalManagedWorktree({')
    )
  })

  it('routes the first-time question to the app window', () => {
    expect(hookSource).toContain('this.notifier?.unityAutoSeedOffer?.(')
    expect(windowSource).toContain("'ui:unityAutoSeedOffer', offer)")
  })
})
