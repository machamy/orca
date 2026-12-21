import { useMemo } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { GlobalSettings } from '../../../../../../shared/settings/global-settings-types'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { WorktreeLineage } from '../../../../../../shared/worktree/lineage-types'
import type { Worktree } from '../../../../../../shared/worktree/types'
import {
  getWorktreeExecutionHostId,
  parseExecutionHostId,
  type ExecutionHostId
} from '../../../../../../shared/execution-host/execution-host'
import { WORKTREE_FOLDERS_RUNTIME_CAPABILITY } from '../../../../../../shared/fork-runtime-capabilities'
import { isValidResolvedWorktreeLineageEdge } from '../../../../../../shared/worktree/lineage/resolved-worktree-lineage'
import {
  resolveWorktreeFolderTree,
  type ResolvedWorktreeFolderTree,
  type WorktreeFolderMember
} from '../../../../../../shared/worktree-folder/resolve'
import {
  worktreeFolderHostRepoKey,
  type SidebarWorktreeFolderModel,
  type SidebarWorktreeFolderProject
} from '../../../../../../shared/sidebar-list/worktree-folder-rows'
import { getCyclicProjectedWorktreeLineageIds } from '../../../../../../shared/sidebar-list/lineage/worktree-lineage-projection'
import {
  getProjectedWorktreeLineage,
  type WorktreeWithInlineLineage
} from '../../../../../../shared/worktree/lineage/workspace-lineage-graph'
import { findWorktreeFolderOwnerRepo } from '../../../../../../shared/worktree-folder/owner-repo'

// Emission and row keys live in the shared builder; the window only resolves membership.
export {
  getWorktreeFolderGroupKey,
  shouldRenderWorktreeFoldersForGroupBy,
  type SidebarWorktreeFolderModel
} from '../../../../../../shared/sidebar-list/worktree-folder-rows'

type FolderSettings = Pick<GlobalSettings, 'experimentalWorktreeFolders'> | null

/** The one slice of runtime status folder emission reads. */
export type WorktreeFolderRuntimeStatusLookup = ReadonlyMap<
  string,
  { status: { capabilities?: readonly string[] } | null } | undefined
>

/**
 * G5a: a paired host that does not advertise `worktree.folders.v1` can still
 * echo folder records it does not understand while never projecting membership
 * — folders with zero members everywhere. Suppress that host's folder rows so
 * the sidebar reads "this host doesn't know folders", not "your folders are
 * empty". Records stay in the store untouched; nothing is deleted. An absent
 * status (not probed yet) does not suppress — only a known capability gap does.
 */
export function isWorktreeFolderEmissionSuppressedForHost(
  hostId: ExecutionHostId,
  runtimeStatusByEnvironmentId: WorktreeFolderRuntimeStatusLookup | null | undefined
): boolean {
  const parsed = parseExecutionHostId(hostId)
  if (parsed?.kind !== 'runtime') {
    return false
  }
  const status = runtimeStatusByEnvironmentId?.get(parsed.environmentId)?.status
  if (!status) {
    return false
  }
  return status.capabilities?.includes(WORKTREE_FOLDERS_RUNTIME_CAPABILITY) !== true
}

/**
 * Resolver input for one host's slice of one project. The lineage edge is the
 * *validated, projected* one — the same edge `appendWorktreeRows` nests by — so
 * membership buckets can never disagree with the rendered subtrees (C9/B5).
 */
export function resolveWorktreeFolderTreeForProject(args: {
  repo: Repo
  worktrees: readonly Worktree[]
  lineageById: Record<string, WorktreeLineage>
  cyclicLineageIds: ReadonlySet<string>
}): ResolvedWorktreeFolderTree {
  const byId = new Map(args.worktrees.map((worktree) => [worktree.id, worktree]))
  const members: WorktreeFolderMember[] = args.worktrees.map((worktree) => {
    const projected = getProjectedWorktreeLineage(worktree, args.lineageById)
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: resolved rows may carry an inline lineage the Worktree type omits; it is only read, never trusted over a matching projection.
    const inline = (worktree as WorktreeWithInlineLineage).lineage
    const lineage = projected?.worktreeInstanceId === worktree.instanceId ? projected : inline
    const parent =
      lineage && !args.cyclicLineageIds.has(worktree.id) ? byId.get(lineage.parentWorktreeId) : null
    const parentWorktreeId =
      parent && lineage && isValidResolvedWorktreeLineageEdge(worktree, parent, lineage)
        ? parent.id
        : null
    return { id: worktree.id, parentWorktreeId, worktreeFolderId: worktree.worktreeFolderId }
  })
  return resolveWorktreeFolderTree(args.repo.worktreeFolders, members)
}

/**
 * Resolve folder membership once per project per host, from the full visible
 * worktree set — before any lane splitting (§6). Returns null when the toggle
 * is off or no repo in play has folder records, so every caller falls through
 * to the untouched, byte-identical row path (C1/X1).
 */
export function resolveSidebarWorktreeFolders(args: {
  worktrees: readonly Worktree[]
  repos: readonly Repo[]
  repoMap: ReadonlyMap<string, Repo>
  settings: FolderSettings | undefined
  lineageById: Record<string, WorktreeLineage>
  cyclicLineageIds: ReadonlySet<string>
  defaultHostId: ExecutionHostId
  runtimeStatusByEnvironmentId?: WorktreeFolderRuntimeStatusLookup | null
}): SidebarWorktreeFolderModel | null {
  if (args.settings?.experimentalWorktreeFolders !== true) {
    return null
  }
  const worktreesByHostRepo = new Map<string, { hostId: ExecutionHostId; worktrees: Worktree[] }>()
  for (const worktree of args.worktrees) {
    const hostId = getWorktreeExecutionHostId(
      worktree,
      args.repoMap.get(worktree.repoId),
      args.defaultHostId
    )
    const key = worktreeFolderHostRepoKey(hostId, worktree.repoId)
    const slot = worktreesByHostRepo.get(key)
    if (slot) {
      slot.worktrees.push(worktree)
    } else {
      worktreesByHostRepo.set(key, { hostId, worktrees: [worktree] })
    }
  }

  const byHostRepo = new Map<string, SidebarWorktreeFolderProject>()
  for (const [key, slot] of worktreesByHostRepo) {
    if (isWorktreeFolderEmissionSuppressedForHost(slot.hostId, args.runtimeStatusByEnvironmentId)) {
      continue
    }
    const repoId = slot.worktrees[0].repoId
    // Host-correct record first; a worktree carrying the default host can still
    // belong to a repo registered without one, so fall back to the sole record.
    const repo =
      findWorktreeFolderOwnerRepo(args.repos, repoId, slot.hostId) ??
      findWorktreeFolderOwnerRepo(args.repos, repoId, null)
    if (!repo?.worktreeFolders?.length) {
      continue
    }
    byHostRepo.set(key, {
      hostId: slot.hostId,
      repo,
      resolved: resolveWorktreeFolderTreeForProject({
        repo,
        worktrees: slot.worktrees,
        lineageById: args.lineageById,
        cyclicLineageIds: args.cyclicLineageIds
      })
    })
  }
  return byHostRepo.size > 0 ? { byHostRepo } : null
}

function worktreeFolderCapabilityGapKey(
  statuses: WorktreeFolderRuntimeStatusLookup | null | undefined
): string {
  const gaps: string[] = []
  for (const [environmentId, entry] of statuses ?? []) {
    if (
      entry?.status &&
      entry.status.capabilities?.includes(WORKTREE_FOLDERS_RUNTIME_CAPABILITY) !== true
    ) {
      gaps.push(environmentId)
    }
  }
  return gaps.sort().join('\n')
}

function capabilityGapLookup(key: string): WorktreeFolderRuntimeStatusLookup {
  return new Map(key ? key.split('\n').map((id) => [id, { status: { capabilities: [] } }]) : [])
}

/** The window's folder model for the shared row planner; null when folders are off or unused. */
export function useSidebarWorktreeFolderModel(args: {
  worktrees: readonly Worktree[]
  repos: readonly Repo[]
  repoMap: ReadonlyMap<string, Repo>
  settings: FolderSettings | undefined
  lineageById: Record<string, WorktreeLineage>
  worktreeMap: Map<string, Worktree>
  defaultHostId: ExecutionHostId
}): SidebarWorktreeFolderModel | null {
  const { worktrees, repos, repoMap, settings, lineageById, worktreeMap, defaultHostId } = args
  // Why a key: subscribing to the whole status map re-planned the sidebar on every health tick.
  const capabilityGapKey = useAppStoreKey(
    'runtimeStatusByEnvironmentId',
    worktreeFolderCapabilityGapKey
  )
  const runtimeStatusByEnvironmentId = useMemo(
    () => capabilityGapLookup(capabilityGapKey),
    [capabilityGapKey]
  )
  return useMemo(
    () =>
      resolveSidebarWorktreeFolders({
        worktrees,
        repos,
        repoMap,
        settings,
        lineageById,
        cyclicLineageIds: getCyclicProjectedWorktreeLineageIds(lineageById, worktreeMap),
        defaultHostId,
        runtimeStatusByEnvironmentId
      }),
    [
      worktrees,
      repos,
      repoMap,
      settings,
      lineageById,
      worktreeMap,
      defaultHostId,
      runtimeStatusByEnvironmentId
    ]
  )
}
