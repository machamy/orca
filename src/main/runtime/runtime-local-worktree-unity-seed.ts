import { basename } from 'node:path'
import { isLocallyRunnableUnityRepo } from '../../shared/unity-repo-eligibility'
import type { UnityRepo } from '../../shared/unity-repo-settings'
import { getRepoIdFromWorktreeId } from '../../shared/worktree/id'
import { listWorktreeGraph } from '../git/worktrees/catalog/worktree-scan-cache'
import { autoSeedUnityCacheAfterWorktreeCreate } from '../unity/unity-auto-seed'
import { readUnityEditorVersion } from '../unity/unity-project-worktree'
import type { RuntimeStore } from './construction/runtime-store-contract'
import type { OrcaRuntimeService } from './orca-runtime'
import type { RuntimeWorktreeLifecycleEvent } from './workspaces/lifecycle/worktree-lifecycle-event'

// Restoring an archived workspace announces `created` too, but keeps its original creation time.
const FRESH_CREATE_MS = 10 * 60_000

type UnityAutoSeedOffer = { repoId: string; worktreePath: string }
type UnityAutoSeedOfferListener = (runtime: OrcaRuntimeService, offer: UnityAutoSeedOffer) => void

let offerListener: UnityAutoSeedOfferListener | null = null

/** Only the desktop app has a window to ask; a headless host leaves this unset. */
export function setUnityAutoSeedOfferListener(listener: UnityAutoSeedOfferListener): void {
  offerListener = listener
}

export function autoSeedUnityAfterLocalWorktreeCreate(args: {
  repo: UnityRepo
  worktreePath: string
  /** Every path the repo's worktrees occupy; the default checkout is filtered here. */
  repoWorktreePaths: readonly string[]
  offer: () => void
}): void {
  const { repo, worktreePath } = args
  // Every safety gate (live editors, atomic staging, session-file purge) lives
  // inside the seeder; a refusal is normal and the context menu remains the
  // manual path.
  void autoSeedUnityCacheAfterWorktreeCreate({
    sourcePath: repo.path,
    worktreePath,
    decision: repo.unityAutoSeedCache,
    tint: repo.unityWorktreeTint !== false,
    ...(repo.unityTintOverrides ? { tintOverridesByLabel: repo.unityTintOverrides } : {}),
    // The repo-path checkout keeps Unity's default grey, so it is not a sibling.
    tintSiblingLabels: args.repoWorktreePaths
      .filter((path) => path !== repo.path)
      .map((path) => basename(path)),
    offer: args.offer,
    onOutcome: (outcome) => {
      if (outcome.seeded || outcome.reason === 'not_a_unity_project') {
        return
      }
      const detail = 'detail' in outcome && outcome.detail ? ` (${outcome.detail})` : ''
      console.warn(`[unity] auto-seed skipped for ${worktreePath}: ${outcome.reason}${detail}`)
    }
  })
}

async function seedCreatedWorktree(
  repo: UnityRepo,
  worktreePath: string,
  offer: () => void
): Promise<void> {
  // Listing starts a git scan, so declined and non-Unity repos stop before it.
  if (repo.unityAutoSeedCache === false || (await readUnityEditorVersion(worktreePath)) === null) {
    return
  }
  const worktrees = await listWorktreeGraph(repo.path)
  autoSeedUnityAfterLocalWorktreeCreate({
    repo,
    worktreePath,
    repoWorktreePaths: worktrees.map(({ path }) => path),
    offer
  })
}

type CreatedWorktreeStore = Pick<RuntimeStore, 'getRepo' | 'getWorktreeMeta'>

/** Copies the default checkout's Unity cache into a fresh local worktree, so its first open skips the full reimport. */
function seedOnCreate(
  runtime: OrcaRuntimeService,
  store: CreatedWorktreeStore,
  event: RuntimeWorktreeLifecycleEvent
): void {
  if (event.kind !== 'created') {
    return
  }
  const repo: UnityRepo | undefined = store.getRepo(getRepoIdFromWorktreeId(event.worktreeId))
  const createdAt = store.getWorktreeMeta(event.worktreeId)?.createdAt ?? 0
  if (!repo || !isLocallyRunnableUnityRepo(repo) || Date.now() - createdAt > FRESH_CREATE_MS) {
    return
  }
  seedCreatedWorktree(repo, event.path, () =>
    offerListener?.(runtime, { repoId: repo.id, worktreePath: event.path })
  ).catch((error) => console.warn('[unity] auto-seed after worktree create failed:', error))
}

/** Covers worktrees the runtime creates: the CLI, phones, automations and agents. */
export function seedUnityWorktreesOnCreate(
  runtime: OrcaRuntimeService,
  store: CreatedWorktreeStore
): void {
  runtime.parts.events.onWorktreeLifecycle((event) => seedOnCreate(runtime, store, event))
}

/** Covers worktrees the app window creates, which the runtime's listeners never hear about. */
export function withUnitySeedOnCreate(
  runtime: OrcaRuntimeService,
  store: CreatedWorktreeStore,
  announce: (event: RuntimeWorktreeLifecycleEvent) => void
): (event: RuntimeWorktreeLifecycleEvent) => void {
  return (event) => {
    announce(event)
    seedOnCreate(runtime, store, event)
  }
}
