import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { UnityRepo } from '../../shared/unity-repo-settings'
import type { WorktreeMeta } from '../../shared/worktree/meta-types'
import { AgentHookServer } from '../agent-hooks/server/agent-hook-server'
import { createSharedOrcaRuntime } from '../backend/shared-runtime-construction'
import { StatsCollector } from '../stats/collector'
import { partialRuntimeStore } from './construction/test-context/runtime-store-partial-fixture'
import type { OrcaRuntimeService } from './orca-runtime'
import type { RuntimeWorktreeLifecycleEvent } from './workspaces/lifecycle/worktree-lifecycle-event'

const seed = vi.fn()
const readUnityEditorVersion = vi.fn()
vi.mock('../unity/unity-auto-seed', () => ({
  autoSeedUnityCacheAfterWorktreeCreate: (args: unknown) => seed(args)
}))
vi.mock('../unity/unity-project-worktree', () => ({
  readUnityEditorVersion: (path: string) => readUnityEditorVersion(path)
}))
const listWorktreeGraph = vi.fn()
vi.mock('../git/worktrees/catalog/worktree-scan-cache', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  listWorktreeGraph: (repoPath: string) => listWorktreeGraph(repoPath)
}))

import {
  autoSeedUnityAfterLocalWorktreeCreate,
  setUnityAutoSeedOfferListener,
  withUnitySeedOnCreate
} from './runtime-local-worktree-unity-seed'

const repo: UnityRepo = {
  id: 'repo-1',
  path: '/repos/game',
  displayName: 'game',
  badgeColor: '#000',
  addedAt: 0,
  unityAutoSeedCache: true,
  unityTintOverrides: { 'feature-a': '#112233' }
}
const META: WorktreeMeta = {
  displayName: 'feature-b',
  comment: '',
  linkedIssue: null,
  linkedPR: null,
  linkedLinearIssue: null,
  isArchived: false,
  isUnread: false,
  isPinned: false,
  sortOrder: 0,
  lastActivityAt: 0
}
const created: RuntimeWorktreeLifecycleEvent = {
  kind: 'created',
  worktreeId: 'repo-1::/wt/game/feature-b',
  path: '/wt/game/feature-b',
  branch: 'feature-b'
}

const NOW = 1_700_000_000_000

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  vi.clearAllMocks()
  seed.mockResolvedValue(undefined)
  readUnityEditorVersion.mockResolvedValue('6000.1.1f1')
  listWorktreeGraph.mockResolvedValue([
    { path: '/repos/game' },
    { path: '/wt/game/feature-a' },
    { path: '/wt/game/feature-b' }
  ])
})

afterEach(() => vi.useRealTimers())

describe('autoSeedUnityAfterLocalWorktreeCreate', () => {
  it('hands the seeder the repo choice, the tint, and sibling labels without the default checkout', () => {
    const offer = vi.fn()
    autoSeedUnityAfterLocalWorktreeCreate({
      repo,
      worktreePath: '/wt/game/feature-b',
      repoWorktreePaths: ['/repos/game', '/wt/game/feature-a', '/wt/game/feature-b'],
      offer
    })

    expect(seed).toHaveBeenCalledTimes(1)
    expect(seed.mock.calls[0]?.[0]).toMatchObject({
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
    expect(seed.mock.calls[0]?.[0]).toMatchObject({ tint: false })
  })
})

describe('worktrees created through the shared runtime', () => {
  /** Announces one event on the runtime every host builds, then lets the seed settle. */
  async function announce(
    event: RuntimeWorktreeLifecycleEvent,
    row: UnityRepo | undefined,
    createdAt = NOW
  ): Promise<OrcaRuntimeService> {
    const { runtime } = createSharedOrcaRuntime({
      store: partialRuntimeStore({
        getRepo: () => row,
        getWorktreeMeta: () => ({ ...META, createdAt })
      }),
      stats: new StatsCollector(),
      agentHookServer: new AgentHookServer()
    })
    Reflect.get(runtime, 'emitWorktreeLifecycle').call(runtime, event)
    await new Promise((resolve) => setImmediate(resolve))
    return runtime
  }

  it('seeds a fresh worktree with every checkout git knows as a sibling', async () => {
    await announce(created, repo)
    expect(seed.mock.calls.map(([args]) => args)).toMatchObject([
      { worktreePath: '/wt/game/feature-b', tintSiblingLabels: ['feature-a', 'feature-b'] }
    ])
  })

  it('asks the listener when the project has no stored choice', async () => {
    const listener = vi.fn()
    setUnityAutoSeedOfferListener(listener)
    seed.mockImplementation(async (args: { offer: () => void }) => args.offer())

    const runtime = await announce(created, { ...repo, unityAutoSeedCache: undefined })

    expect(listener).toHaveBeenCalledWith(runtime, {
      repoId: 'repo-1',
      worktreePath: '/wt/game/feature-b'
    })
  })

  it.each([
    ['a removal', { kind: 'removed', worktreeId: created.worktreeId, path: created.path }, repo, 0],
    ['a restored archive', created, repo, 60 * 60_000],
    ['a folder project', created, { ...repo, kind: 'folder' }, 0],
    ['an SSH project', created, { ...repo, connectionId: 'ssh-1' }, 0],
    ['a declined project', created, { ...repo, unityAutoSeedCache: false }, 0],
    ['an unknown project', created, undefined, 0]
  ] satisfies [string, RuntimeWorktreeLifecycleEvent, UnityRepo | undefined, number][])(
    'leaves %s alone',
    async (_name, event, row, age) => {
      await announce(event, row, NOW - age)
      expect(seed).not.toHaveBeenCalled()
      expect(listWorktreeGraph).not.toHaveBeenCalled()
    }
  )

  it('never lists worktrees of a project without Unity', async () => {
    readUnityEditorVersion.mockResolvedValue(null)
    await announce(created, repo)
    expect(listWorktreeGraph).not.toHaveBeenCalled()
    expect(seed).not.toHaveBeenCalled()
  })

  it('seeds a worktree the app window created, after the plugins heard about it', async () => {
    const order: string[] = []
    seed.mockImplementation(async () => order.push('seed'))
    const store = partialRuntimeStore({
      getRepo: () => repo,
      getWorktreeMeta: () => ({ ...META, createdAt: NOW })
    })
    const { runtime } = createSharedOrcaRuntime({
      store,
      stats: new StatsCollector(),
      agentHookServer: new AgentHookServer()
    })

    withUnitySeedOnCreate(runtime, store, () => order.push('plugins'))(created)
    await new Promise((resolve) => setImmediate(resolve))

    expect(order).toEqual(['plugins', 'seed'])
  })
})
