import {
  normalizeRuntimePathForComparison,
  relativePathInsideRoot
} from '../../file-access/cross-platform-path'
import { parseWslUncPath } from '../../file-access/wsl-paths'
import { isFolderRepo } from '../../repository/repo-kind'
import {
  isRuntimePathAbsoluteForRepo,
  resolveConfiguredWorktreeBasePaths,
  resolveWorkspaceLayoutPath
} from '../paths/configured-worktree-base-path'
import {
  isAgentScratchWorktreePath,
  type AgentScratchWorktreePathMatcher
} from './agent-scratch-worktrees'
import {
  createWorktreeVisibilitySourceMatcher,
  resolveCustomWorktreeVisibilitySources,
  type WorktreeVisibilitySourceMatcher
} from './visibility-sources'
import { isLegacyRepoForExternalWorktreeVisibility } from './external-worktree-visibility'
import { shouldShowWorktree } from './worktree-visibility-resolution'
import type { GlobalSettings } from '../../settings/global-settings-types'
import type { OrcaWorkspaceLayout } from '../paths/orca-workspace-layout'
import type { Repo } from '../../repository/repo-types'
import type { WorktreeMeta } from '../meta-types'
import type { DetectedWorktree, Worktree, WorktreeOwnership } from '../types'

export function buildKnownOrcaWorkspaceLayouts(
  settings: Pick<GlobalSettings, 'workspaceDir' | 'nestWorkspaces' | 'workspaceDirHistory'>,
  repo?: Pick<Repo, 'path' | 'connectionId' | 'worktreeBasePath'>
): OrcaWorkspaceLayout[] {
  const layouts: OrcaWorkspaceLayout[] = []
  for (const basePath of resolveConfiguredWorktreeBasePaths(repo)) {
    layouts.push({ path: basePath, nestWorkspaces: settings.nestWorkspaces })
  }
  if (settings.workspaceDir && shouldIncludeWorkspaceLayout(repo, settings.workspaceDir)) {
    layouts.push({
      path: repo
        ? resolveWorkspaceLayoutPath(repo.path, settings.workspaceDir)
        : settings.workspaceDir,
      nestWorkspaces: settings.nestWorkspaces
    })
    appendWorkspaceLayouts(
      layouts,
      (settings.workspaceDirHistory ?? [])
        .filter((layout) => shouldIncludeWorkspaceLayout(repo, layout.path))
        .map((layout) => ({
          ...layout,
          path: repo ? resolveWorkspaceLayoutPath(repo.path, layout.path) : layout.path
        }))
    )
  }

  const wslLayouts = repo ? buildWslWorkspaceLayouts(repo.path, settings) : []
  appendWorkspaceLayouts(layouts, wslLayouts)

  const seen = new Set<string>()
  return layouts.filter((layout) => {
    const key = `${normalizeRuntimePathForComparison(layout.path)}:${layout.nestWorkspaces}`
    if (seen.has(key)) {
      return false
    }
    seen.add(key)
    return Boolean(layout.path)
  })
}

function appendWorkspaceLayouts(
  target: OrcaWorkspaceLayout[],
  source: readonly OrcaWorkspaceLayout[]
): void {
  // Persisted workspace history can exceed the argument limit of push(...source).
  for (const layout of source) {
    target.push(layout)
  }
}

function shouldIncludeWorkspaceLayout(
  repo: Pick<Repo, 'path' | 'connectionId'> | undefined,
  layoutPath: string
): boolean {
  return !repo?.connectionId || !isRuntimePathAbsoluteForRepo(repo.path, layoutPath)
}

function buildWslWorkspaceLayouts(
  repoPath: string,
  settings: Pick<GlobalSettings, 'nestWorkspaces' | 'workspaceDirHistory'>
): OrcaWorkspaceLayout[] {
  const parsed = parseWslUncPath(repoPath)
  if (!parsed) {
    return []
  }
  const homeMatch = parsed.linuxPath.match(/^\/home\/[^/]+(?:\/|$)/)
  const linuxHome = homeMatch?.[0].replace(/\/$/, '')
  if (!linuxHome) {
    return []
  }
  const root = `//wsl.localhost/${parsed.distro}${linuxHome}/orca/workspaces`
  const historicalModes = (settings.workspaceDirHistory ?? []).map(
    (layout) => layout.nestWorkspaces
  )
  const modes = [settings.nestWorkspaces, ...historicalModes]
  return [...new Set(modes)].map((nestWorkspaces) => ({ path: root, nestWorkspaces }))
}

export function classifyWorktreeOwnership(args: {
  repo: Pick<Repo, 'path' | 'worktreeBasePath'>
  worktree: Pick<Worktree, 'path' | 'isMainWorktree'>
  meta?: WorktreeMeta
  hasStrongOrcaMeta?: boolean
  settings: Pick<GlobalSettings, 'workspaceDir' | 'nestWorkspaces' | 'workspaceDirHistory'>
  knownOrcaLayouts: OrcaWorkspaceLayout[]
  agentScratchWorktreePathMatcher?: AgentScratchWorktreePathMatcher
  worktreeVisibilitySourceMatcher?: WorktreeVisibilitySourceMatcher
  visibilitySource?: ReturnType<WorktreeVisibilitySourceMatcher>
}): WorktreeOwnership {
  if (args.hasStrongOrcaMeta ?? hasStrongOrcaMetadata(args.meta)) {
    return 'orca-managed'
  }

  const visibilitySource =
    args.visibilitySource !== undefined
      ? args.visibilitySource
      : args.worktreeVisibilitySourceMatcher?.(args.worktree.path)
  if (visibilitySource?.kind === 'built-in') {
    return 'agent-scratch'
  }
  const configuredBasePaths = resolveConfiguredWorktreeBasePaths(args.repo)
  // Classify tool scratch before layout heuristics; explicitly configured project bases remain exempt (#9388, #15232).
  if (
    args.agentScratchWorktreePathMatcher?.(args.worktree.path) ??
    isAgentScratchWorktreePath(args.repo.path, args.worktree.path, configuredBasePaths)
  ) {
    return 'agent-scratch'
  }

  for (let i = 0; i < configuredBasePaths.length; i += 1) {
    if (relativePathInsideRoot(configuredBasePaths[i], args.worktree.path) !== null) {
      // Why: an explicit project base is trusted even when global workspace nesting is flat.
      return 'external'
    }
  }

  if (isUnderFlatOrUntrustedOrcaRoot(args.worktree.path, args.knownOrcaLayouts)) {
    return 'unknown-legacy'
  }

  if (canClassifyAsExternal(args.worktree.path, args.knownOrcaLayouts)) {
    // An Orca-shaped path alone cannot prove creation; users can git worktree add there.
    return 'external'
  }

  return 'unknown-legacy'
}

export function toDetectedWorktree(args: {
  repo: Repo
  worktree: Worktree
  meta?: WorktreeMeta
  settings: Pick<
    GlobalSettings,
    'workspaceDir' | 'nestWorkspaces' | 'workspaceDirHistory' | 'worktreeVisibilityDefaults'
  >
  knownOrcaLayouts: OrcaWorkspaceLayout[]
  isLegacyRepoForVisibility?: boolean
  agentScratchWorktreePathMatcher?: AgentScratchWorktreePathMatcher
  worktreeVisibilitySourceMatcher?: WorktreeVisibilitySourceMatcher
}): DetectedWorktree {
  const sourceMatcher =
    args.worktreeVisibilitySourceMatcher ??
    createWorktreeVisibilitySourceMatcher(
      [args.repo.path],
      resolveCustomWorktreeVisibilitySources(args.repo, args.settings.worktreeVisibilityDefaults),
      resolveConfiguredWorktreeBasePaths(args.repo)
    )
  const visibilitySource = sourceMatcher(args.worktree.path)
  const ownership = classifyWorktreeOwnership({
    repo: args.repo,
    worktree: args.worktree,
    meta: args.meta,
    settings: args.settings,
    knownOrcaLayouts: args.knownOrcaLayouts,
    agentScratchWorktreePathMatcher: args.agentScratchWorktreePathMatcher,
    visibilitySource
  })
  const selectedCheckout = areRuntimePathsEqual(args.worktree.path, args.repo.path)
  const isLegacyRepoForVisibility =
    args.isLegacyRepoForVisibility ?? isLegacyRepoForExternalWorktreeVisibility(args.repo)
  const visible = shouldShowWorktree({
    worktree: args.worktree,
    ownership,
    repo: args.repo,
    isLegacyRepoForVisibility,
    isSelectedCheckout: selectedCheckout,
    importedExternalWorktreePaths: args.repo.importedExternalWorktreePaths,
    visibilityDefaults: args.settings.worktreeVisibilityDefaults,
    visibilitySource
  })

  return {
    ...args.worktree,
    ownership,
    selectedCheckout,
    visible,
    ...(visibilitySource ? { visibilitySource } : {})
  }
}

export function applyMetadataFallbackVisibility(detected: DetectedWorktree): DetectedWorktree {
  if (detected.ownership === 'agent-scratch' || detected.visibilitySource) {
    // Why: retain scratch policy, including explicit imports, while ordinary fallback fails open.
    return detected
  }
  return {
    ...detected,
    visible: true,
    ownership: detected.ownership === 'orca-managed' ? 'orca-managed' : 'unknown-legacy'
  }
}

export function areRuntimePathsEqual(leftPath: string, rightPath: string): boolean {
  return (
    normalizeRuntimePathForComparison(leftPath) === normalizeRuntimePathForComparison(rightPath)
  )
}

/** The row occupying the repo's default path — what users read as the primary
 *  workspace. After a default-worktree switch, git's main worktree (the .git
 *  holder) moves away with the displaced checkout, so user-facing badges,
 *  sorting, visibility and delete guards must key on the path. Falls back to
 *  isMainWorktree when the owning repo is unknown.
 *
 *  Git repos only: folder-mode projects seat N instances at the repo path, so a
 *  path match there is not a "default checkout" — those instances are ordinary
 *  deletable rows. Their own root row is handled by the isMainWorktree fallback. */
export function isDefaultCheckoutWorkspace(
  worktree: Pick<Worktree, 'path' | 'isMainWorktree'>,
  repo: Pick<Repo, 'path' | 'kind'> | null | undefined
): boolean {
  if (!repo) {
    return worktree.isMainWorktree
  }
  if (isFolderRepo(repo)) {
    return false
  }
  if (!repo.path || !worktree.path) {
    // A partial row (no path yet) can't be compared; use the same fallback as an unknown repo.
    return worktree.isMainWorktree
  }
  return areRuntimePathsEqual(worktree.path, repo.path)
}

/** The row that IS the project folder and so can't be deleted as a worktree —
 *  git's main worktree, or (after a default-worktree switch) the linked checkout
 *  now sitting at the repo path. Deleting it goes through project removal. */
export function isProjectFolderRow(
  worktree: Pick<Worktree, 'path' | 'isMainWorktree'>,
  repo: Pick<Repo, 'path' | 'kind'> | null | undefined
): boolean {
  return worktree.isMainWorktree || isDefaultCheckoutWorkspace(worktree, repo)
}

/** The repo's guaranteed entry-point row (the checkout at the repo path), used
 *  to protect a project from vanishing under "Hide sleeping" (#8873). Unlike
 *  isDefaultCheckoutWorkspace this INCLUDES folder-mode roots/instances, which
 *  also sit at the repo path and often have no sibling row. A displaced Git main
 *  (path ≠ repo path after a switch) is NOT an entry point and sweeps normally. */
export function isRepoPathEntryPoint(
  worktree: Pick<Worktree, 'path' | 'isMainWorktree'>,
  repo: Pick<Repo, 'path'> | null | undefined
): boolean {
  return repo ? areRuntimePathsEqual(worktree.path, repo.path) : worktree.isMainWorktree
}

export function hasStrongOrcaMetadata(meta: WorktreeMeta | undefined): boolean {
  return Boolean(
    meta?.orcaCreatedAt ||
    meta?.orcaCreationWorkspaceLayout ||
    meta?.createdAt ||
    meta?.createdWithAgent ||
    meta?.pushTarget ||
    meta?.sparseBaseRef ||
    meta?.sparsePresetId ||
    meta?.preserveBranchOnDelete
  )
}

function isUnderFlatOrUntrustedOrcaRoot(
  worktreePath: string,
  knownOrcaLayouts: OrcaWorkspaceLayout[]
): boolean {
  for (const layout of knownOrcaLayouts) {
    const relative = relativePathInsideRoot(layout.path, worktreePath)
    if (relative === null) {
      continue
    }
    if (!layout.nestWorkspaces) {
      return true
    }
  }
  return false
}

function canClassifyAsExternal(
  worktreePath: string,
  knownOrcaLayouts: OrcaWorkspaceLayout[]
): boolean {
  if (knownOrcaLayouts.length === 0) {
    return false
  }
  for (const layout of knownOrcaLayouts) {
    const relative = relativePathInsideRoot(layout.path, worktreePath)
    if (relative === null) {
      continue
    }
    return layout.nestWorkspaces
  }
  return true
}
