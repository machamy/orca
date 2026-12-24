import { appStoreActions } from '@/store/actions'
import type { RepoUpdate } from '@/store/repos/repo-state'
import { getRepoExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { UnityRepo, UnityRepoSettings } from '../../../../shared/unity-repo-settings'

/** Saves Unity choices on the project's own record; a paired server drops the keys it does not know. */
export function updateUnityRepoSettings(
  repo: Pick<UnityRepo, 'id' | 'executionHostId' | 'connectionId'>,
  settings: UnityRepoSettings
): Promise<boolean> {
  const updates: RepoUpdate & UnityRepoSettings = settings
  // Two computers can hold projects with the same id.
  return appStoreActions.updateRepo(repo.id, updates, { hostId: getRepoExecutionHostId(repo) })
}
