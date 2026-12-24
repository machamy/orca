import { toast } from 'sonner'
import { forkTranslate } from '@/i18n/fork-translate'
import { useAppStore } from '@/store'
import { isRepoOnCatalogHost } from '../../../shared/execution-host/execution-host'
import { updateUnityRepoSettings } from '../components/sidebar/update-unity-repo-settings'

/**
 * Fork: the first Unity worktree of a project with no stored choice asks once, and the toast
 * says where the setting lives so "later" is a real option.
 */
export function installUnityAutoSeedOffer(): (() => void) | undefined {
  return window.api.unity?.onAutoSeedOffer(({ repoId, worktreePath }) => {
    const applyChoice = (autoSeed: boolean): void => {
      // This app's own main process asks, so the project is a local one.
      void updateUnityRepoSettings({ id: repoId }, { unityAutoSeedCache: autoSeed }).catch(
        () => undefined
      )
      if (!autoSeed) {
        return
      }
      const repo = useAppStore
        .getState()
        .repos.find((candidate) => candidate.id === repoId && isRepoOnCatalogHost(candidate))
      if (repo) {
        void copyCacheNow(worktreePath, repo.path)
      }
    }
    toast(
      forkTranslate(
        'auto.hooks.useIpcEvents.unityAutoSeedOfferTitle',
        'Copy the Unity cache into new worktrees of this project?'
      ),
      {
        description: forkTranslate(
          'auto.hooks.useIpcEvents.unityAutoSeedOfferBody',
          'Skips the full first-open reimport. You can change this anytime from the project’s ⋯ menu.'
        ),
        duration: 30_000,
        action: {
          label: forkTranslate('auto.hooks.useIpcEvents.unityAutoSeedYes', 'Always copy'),
          onClick: () => applyChoice(true)
        },
        cancel: {
          label: forkTranslate('auto.hooks.useIpcEvents.unityAutoSeedNo', 'Not for this project'),
          onClick: () => applyChoice(false)
        }
      }
    )
  })
}

async function copyCacheNow(worktreePath: string, sourcePath: string): Promise<void> {
  const result = await window.api.unity
    .seedWorktreeCache({ worktreePath, sourcePath })
    .catch(() => undefined)
  if (!result) {
    return
  }
  if (result.seeded) {
    toast.success(
      forkTranslate(
        'auto.hooks.useIpcEvents.unityAutoSeeded',
        'Unity cache copied — this repo now seeds every new worktree'
      )
    )
    return
  }
  toast.error(
    forkTranslate(
      'auto.hooks.useIpcEvents.unityAutoSeedFailed',
      'Unity cache copy did not run ({{reason}}) — use the worktree context menu to retry',
      { reason: result.reason }
    )
  )
}
