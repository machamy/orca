import { create } from 'zustand'
import type { UnitySidebarTintMode } from '../../../../shared/unity-repo-settings'

/** `'pending'` is a real state, not a placeholder for `'no'`: a caller must show
 *  nothing until the answer is `'yes'`, rather than guess colour on. */
export type UnityProjectRepoProbe = {
  /** The repo path this answer describes; a repo that moves is re-probed. */
  path: string
  state: 'pending' | 'yes' | 'no'
}

/** Renderer memory only: neither half reaches the repo record, persistence or IPC. */
type UnitySessionState = {
  projectProbeByRepoId: Record<string, UnityProjectRepoProbe>
  /** The sidebar tint mode a project menu is hovering right now. */
  sidebarPreviewByRepoId: Record<string, UnitySidebarTintMode>
}

export const useUnitySessionState = create<UnitySessionState>()(() => ({
  projectProbeByRepoId: {},
  sidebarPreviewByRepoId: {}
}))

function withoutRepo<T>(entries: Record<string, T>, repoId: string): Record<string, T> {
  const next = { ...entries }
  delete next[repoId]
  return next
}

/** Applies an answer only while the repo still sits at the path that was asked about. */
function settleProbe(
  repoId: string,
  repoPath: string,
  state: UnityProjectRepoProbe['state'] | null
): void {
  useUnitySessionState.setState((current) => {
    const probes = current.projectProbeByRepoId
    if (probes[repoId]?.path !== repoPath) {
      return current
    }
    return {
      projectProbeByRepoId:
        state === null
          ? withoutRepo(probes, repoId)
          : { ...probes, [repoId]: { path: repoPath, state } }
    }
  })
}

/** One filesystem probe per repo and session, however many rows ask. */
export function probeUnityProjectRepo(repoId: string, repoPath: string): void {
  const probe = window.api?.unity?.worktreeStatus
  if (!probe || useUnitySessionState.getState().projectProbeByRepoId[repoId]?.path === repoPath) {
    return
  }
  useUnitySessionState.setState(({ projectProbeByRepoId }) => ({
    projectProbeByRepoId: {
      ...projectProbeByRepoId,
      [repoId]: { path: repoPath, state: 'pending' }
    }
  }))
  // The repo's own checkout answers for the repo, so no second IPC surface is needed.
  void probe({ worktreePath: repoPath, sourcePath: repoPath })
    .then((status) => settleProbe(repoId, repoPath, status.isUnityProject ? 'yes' : 'no'))
    // Dropped, not recorded as 'no', so the next row that mounts retries.
    .catch(() => settleProbe(repoId, repoPath, null))
}

/** A Unity project found elsewhere (the context menu, a shortcut). Upgrade only: one worktree
 *  without Unity files says nothing about the repo. */
export function markUnityProjectRepoDetected(repoId: string, repoPath: string): void {
  useUnitySessionState.setState((current) => {
    const known = current.projectProbeByRepoId[repoId]
    if (known?.path === repoPath && known.state === 'yes') {
      return current
    }
    return {
      projectProbeByRepoId: {
        ...current.projectProbeByRepoId,
        [repoId]: { path: repoPath, state: 'yes' }
      }
    }
  })
}

/** `null` clears the repo's preview, restoring its saved mode. */
export function setUnityTintSidebarPreview(
  repoId: string,
  mode: UnitySidebarTintMode | null
): void {
  useUnitySessionState.setState((current) => {
    const previews = current.sidebarPreviewByRepoId
    // Pointer moves repeat the same option; keeping the identity keeps every row's subscription quiet.
    if (mode === null ? !(repoId in previews) : previews[repoId] === mode) {
      return current
    }
    return {
      sidebarPreviewByRepoId:
        mode === null ? withoutRepo(previews, repoId) : { ...previews, [repoId]: mode }
    }
  })
}
