// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { UnityWorktreeStatus } from '../../../../shared/unity-worktree'
import {
  markUnityProjectRepoDetected,
  probeUnityProjectRepo,
  setUnityTintSidebarPreview,
  useUnitySessionState
} from './unity-session-state'

function status(isUnityProject: boolean): UnityWorktreeStatus {
  return {
    isUnityProject,
    editorVersion: null,
    editorInstalled: false,
    worktreeHasLibrary: false,
    sourceHasLibrary: false,
    riderInstalled: false
  }
}

function stubWorktreeStatus(
  impl: (args: { worktreePath: string; sourcePath: string }) => Promise<UnityWorktreeStatus>
): ReturnType<typeof vi.fn> {
  const worktreeStatus = vi.fn(impl)
  Object.assign(window, { api: { unity: { worktreeStatus } } })
  return worktreeStatus
}

const probes = () => useUnitySessionState.getState().projectProbeByRepoId
const previews = () => useUnitySessionState.getState().sidebarPreviewByRepoId

beforeEach(() => {
  useUnitySessionState.setState({ projectProbeByRepoId: {}, sidebarPreviewByRepoId: {} })
})

afterEach(() => {
  Reflect.deleteProperty(window, 'api')
})

describe('Unity project probe', () => {
  it('marks a repo pending, then records the answer', async () => {
    stubWorktreeStatus(async () => status(true))

    probeUnityProjectRepo('r1', '/repo')
    expect(probes().r1).toEqual({ path: '/repo', state: 'pending' })

    await vi.waitFor(() => expect(probes().r1).toEqual({ path: '/repo', state: 'yes' }))
  })

  it('records a plain repo as no and leaves other repos alone', async () => {
    stubWorktreeStatus(async (args) => status(args.sourcePath === '/unity'))

    probeUnityProjectRepo('r1', '/unity')
    probeUnityProjectRepo('r2', '/plain')

    await vi.waitFor(() => {
      expect(probes().r1?.state).toBe('yes')
      expect(probes().r2?.state).toBe('no')
    })
  })

  it('asks once however many callers there are', async () => {
    const worktreeStatus = stubWorktreeStatus(async () => status(true))

    probeUnityProjectRepo('r1', '/repo')
    probeUnityProjectRepo('r1', '/repo')
    await vi.waitFor(() => expect(probes().r1?.state).toBe('yes'))
    probeUnityProjectRepo('r1', '/repo')

    expect(worktreeStatus).toHaveBeenCalledTimes(1)
  })

  it('ignores the answer for a path the repo has left', async () => {
    const answers: ((value: UnityWorktreeStatus) => void)[] = []
    stubWorktreeStatus(() => new Promise((resolve) => answers.push(resolve)))

    probeUnityProjectRepo('r1', '/repo')
    probeUnityProjectRepo('r1', '/moved')
    answers[0]?.(status(true))
    await Promise.resolve()
    expect(probes().r1).toEqual({ path: '/moved', state: 'pending' })

    answers[1]?.(status(false))
    await vi.waitFor(() => expect(probes().r1).toEqual({ path: '/moved', state: 'no' }))
  })

  it('drops a failed probe so a later caller retries', async () => {
    const worktreeStatus = stubWorktreeStatus(async () => {
      throw new Error('nope')
    })

    probeUnityProjectRepo('r1', '/repo')
    await vi.waitFor(() => expect('r1' in probes()).toBe(false))
    probeUnityProjectRepo('r1', '/repo')

    expect(worktreeStatus).toHaveBeenCalledTimes(2)
  })

  it('does nothing where the bridge is absent', () => {
    probeUnityProjectRepo('r1', '/repo')

    expect(probes()).toEqual({})
  })

  it('upgrades a cached no when a Unity project is later sighted', async () => {
    stubWorktreeStatus(async () => status(false))
    probeUnityProjectRepo('r1', '/repo')
    await vi.waitFor(() => expect(probes().r1?.state).toBe('no'))

    markUnityProjectRepoDetected('r1', '/repo')

    expect(probes().r1?.state).toBe('yes')
  })

  it('keeps a repeated sighting from churning subscribers', () => {
    markUnityProjectRepoDetected('r1', '/repo')
    const before = probes()

    markUnityProjectRepoDetected('r1', '/repo')

    expect(probes()).toBe(before)
  })
})

describe('sidebar tint preview', () => {
  it('follows the hovered option of one repo and clears on null', () => {
    setUnityTintSidebarPreview('r1', 'wash')
    setUnityTintSidebarPreview('r2', 'chip')
    setUnityTintSidebarPreview('r1', 'off')
    expect(previews()).toEqual({ r1: 'off', r2: 'chip' })

    setUnityTintSidebarPreview('r1', null)
    expect(previews()).toEqual({ r2: 'chip' })
  })

  it('keeps the same record when nothing changes', () => {
    setUnityTintSidebarPreview('r1', 'bar')
    const before = previews()

    setUnityTintSidebarPreview('r1', 'bar')
    setUnityTintSidebarPreview('r2', null)

    expect(previews()).toBe(before)
  })
})
