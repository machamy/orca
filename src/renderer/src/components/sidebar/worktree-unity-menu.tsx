import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { FileCode2, Gamepad2, HardDriveDownload } from 'lucide-react'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { useForkTranslate } from '@/i18n/use-fork-translate'
import { shallow } from '@/store/shallow'
import {
  selectUnityTintSiblingWorktrees,
  unityTintSiblingLabelsOf
} from './unity-tint-sibling-worktrees'
import { markUnityProjectRepoDetected } from './unity-session-state'
import { useUnityWorktreeOpenActions } from './unity-worktree-open-actions'
import { useUnityWorktreeTintMenu } from './worktree-unity-tint-menu'
import { isLocallyRunnableUnityWorkspace } from '../../../../shared/unity-repo-eligibility'
import { isProjectPathCheckout } from '../../../../shared/worktree/project-path-checkout'
import type { UnityRepo } from '../../../../shared/unity-repo-settings'
import type { Worktree } from '../../../../shared/worktree/types'
import type { UnityWorktreeStatus } from '../../../../shared/unity-worktree'

/**
 * Fork: the per-worktree Unity entries of the worktree context menu — cache
 * seeding, "Open in Unity", "Open in Rider", and the seed-first confirm dialog.
 *
 *  - `menuOpen` drives the status probe: a handful of stats per open beats N
 *    probes per sidebar render.
 *  - The dialogs and an in-flight seed outlive the menu, so the caller must stay
 *    mounted after it closes.
 *  - `allWorktrees` may empty on close; the last open snapshot is kept so those
 *    dialogs still tint against the right siblings.
 */
export function useUnityWorktreeMenu(args: {
  worktree: Worktree
  repo: UnityRepo | null
  menuOpen: boolean
  isDeleting: boolean
  allWorktrees: readonly Worktree[]
}): {
  menuItems: React.ReactNode
  confirmDialog: React.ReactNode
} {
  const forkT = useForkTranslate()
  const { worktree, repo, menuOpen, isDeleting, allWorktrees } = args
  // Fork: a probe answers for one (worktree, source) pair, and the Agent Map
  // swaps that pair under a live hook — so the answer is stored with the pair it
  // describes and read back only for the current one. Without the key the new
  // target rendered the old worktree's menu until its own probe landed.
  const [probedUnityStatus, setProbedUnityStatus] = useState<{
    target: string
    status: UnityWorktreeStatus
  } | null>(null)
  const unityEligible = isLocallyRunnableUnityWorkspace(worktree, repo)
  const repoPath = repo?.path
  const isDefaultWorktreePath = isProjectPathCheckout(worktree, repo)
  const unityProbeTarget = repo ? `${worktree.path}\u0000${repo.path}` : null
  const unityStatus =
    probedUnityStatus && probedUnityStatus.target === unityProbeTarget
      ? probedUnityStatus.status
      : null
  useEffect(() => {
    // `unity` is absent wherever the preload bridge is stubbed; skip the probe rather than throw.
    if (!menuOpen || !unityEligible || !repo || !unityProbeTarget || !window.api?.unity) {
      return
    }
    let cancelled = false
    const repoId = repo.id
    const sourcePath = repo.path
    void window.api.unity
      .worktreeStatus({ worktreePath: worktree.path, sourcePath })
      .then((status) => {
        // Report even when cancelled: the sidebar tint caches one answer per
        // repo per session, and this probe re-validates it for free — a repo
        // that only just became a Unity project lights up from here.
        if (status.isUnityProject) {
          markUnityProjectRepoDetected(repoId, sourcePath)
        }
        if (!cancelled) {
          setProbedUnityStatus({ target: unityProbeTarget, status })
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [menuOpen, unityEligible, repo, worktree.path, unityProbeTarget])
  // Seeding proves the Library exists without re-probing — but only for the pair
  // that was seeded.
  const markWorktreeLibrarySeeded = useCallback(() => {
    setProbedUnityStatus((entry) =>
      entry?.target === unityProbeTarget
        ? { ...entry, status: { ...entry.status, worktreeHasLibrary: true } }
        : entry
    )
  }, [unityProbeTarget])
  const [openMenuWorktrees, setOpenMenuWorktrees] = useState(allWorktrees)
  if (menuOpen && !shallow(openMenuWorktrees, allWorktrees)) {
    setOpenMenuWorktrees(allWorktrees)
  }
  const unityTintSiblingWorktrees = useMemo(
    () => selectUnityTintSiblingWorktrees(openMenuWorktrees, worktree.repoId, repoPath),
    [openMenuWorktrees, repoPath, worktree.repoId]
  )
  const unityTintSiblingLabels = useMemo(
    () => unityTintSiblingLabelsOf(unityTintSiblingWorktrees),
    [unityTintSiblingWorktrees]
  )
  const tintMenu = useUnityWorktreeTintMenu({
    worktree,
    repo,
    isDefaultWorktreePath,
    isDeleting,
    unityTintSiblingLabels,
    unityTintSiblingWorktrees
  })
  const unityActions = useUnityWorktreeOpenActions({
    worktree,
    repo,
    isDefaultWorktreePath,
    unityTintSiblingLabels,
    onSeeded: markWorktreeLibrarySeeded
  })
  const { handleRiderOpen, handleUnitySeed, requestUnityOpen } = unityActions
  const unitySeeding = unityActions.seeding
  const handleUnityOpen = useCallback(() => {
    requestUnityOpen(unityStatus)
  }, [requestUnityOpen, unityStatus])

  const menuItems =
    unityStatus?.isUnityProject && unityEligible ? (
      <>
        {!isDefaultWorktreePath ? (
          <DropdownMenuItem
            onSelect={() => {
              void handleUnitySeed()
            }}
            disabled={
              isDeleting ||
              unitySeeding ||
              unityStatus.worktreeHasLibrary ||
              !unityStatus.sourceHasLibrary
            }
          >
            <HardDriveDownload className="size-3.5" />
            {unityStatus.worktreeHasLibrary
              ? forkT(
                  'auto.components.sidebar.WorktreeContextMenu.unityCachePresent',
                  'Unity Cache Already Present'
                )
              : forkT(
                  'auto.components.sidebar.WorktreeContextMenu.unitySeed',
                  'Copy Unity Cache (from Default)'
                )}
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem onSelect={handleUnityOpen} disabled={isDeleting || unitySeeding}>
          <Gamepad2 className="size-3.5" />
          {forkT('auto.components.sidebar.WorktreeContextMenu.unityOpen', 'Open in Unity')}
        </DropdownMenuItem>
        {unityStatus.riderInstalled ? (
          <DropdownMenuItem
            onSelect={() => {
              void handleRiderOpen()
            }}
            disabled={isDeleting || unitySeeding}
          >
            <FileCode2 className="size-3.5" />
            {forkT('auto.components.sidebar.WorktreeContextMenu.unityRiderOpen', 'Open in Rider')}
          </DropdownMenuItem>
        ) : null}
        {tintMenu.tintMenuItems}
      </>
    ) : null

  return {
    menuItems,
    confirmDialog: (
      <>
        {unityActions.confirmDialog}
        {tintMenu.tintPickerDialog}
      </>
    )
  }
}
