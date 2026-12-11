import type { Repo } from '../../../shared/repository/repo-types'
import { OrcaRuntimeWithGroupFolderSetup } from './creation/runtime-group-folder-setup-host'
import { scheduleUnitySeedAfterLocalWorktreeCreate } from '../runtime-local-worktree-unity-seed'

/** Fork: the create path's Unity seed hook, a class link so workspace-creation.ts carries one fork line. */
export abstract class OrcaRuntimeWithUnitySeedAfterCreate extends OrcaRuntimeWithGroupFolderSetup {
  /** Seeds a Unity repo's fresh worktree from the default checkout in the background, so the first open skips the full reimport. */
  protected scheduleUnitySeedForCreatedWorktree(repo: Repo, worktreePath: string): void {
    scheduleUnitySeedAfterLocalWorktreeCreate({
      repo,
      worktreePath,
      listWorktrees: () => this.listResolvedWorktrees(),
      offer: () => this.notifier?.unityAutoSeedOffer?.({ repoId: repo.id, worktreePath })
    })
  }

  /** Upstream's post-create cache invalidation followed by the seed, so the create path keeps a single fork call. */
  protected invalidateCachesAndSeedCreatedWorktree(repo: Repo, worktreePath: string): void {
    this.invalidateResolvedWorktreeCache()
    this.invalidateWorktreeScanCacheForRepo(repo.id)
    this.scheduleUnitySeedForCreatedWorktree(repo, worktreePath)
  }
}
