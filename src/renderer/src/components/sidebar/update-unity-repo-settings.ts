import { appStoreActions } from '@/store/actions'
import type { RepoUpdate } from '@/store/repos/repo-state'
import type { UnityRepoSettings } from '../../../../shared/unity-repo-settings'

/** Saves Unity choices on the project's own record; a paired server drops the keys it does not know. */
export function updateUnityRepoSettings(
  repoId: string,
  settings: UnityRepoSettings
): Promise<boolean> {
  const updates: RepoUpdate & UnityRepoSettings = settings
  return appStoreActions.updateRepo(repoId, updates)
}
