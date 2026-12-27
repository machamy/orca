import type { GlobalSettings } from '#shared/settings/global-settings-types'
import type { Store } from '../../persistence/loading-store/store'

type AccountListStore = {
  getSettings: () => Partial<
    Pick<
      GlobalSettings,
      'claudeManagedAccounts' | 'codexManagedAccounts' | 'activeCodexManagedAccountId'
    >
  >
  flushPendingOrThrowAsync?: Store['flushPendingOrThrowAsync']
}

/** Runs an account change and writes a changed account list to disk before it settles: a crash
 *  within the write delay would otherwise lose an account whose home is already on disk. */
export async function saveAccountChangesNow<T>(
  store: AccountListStore,
  change: () => Promise<T>
): Promise<T> {
  const lists = () => {
    const { claudeManagedAccounts, codexManagedAccounts } = store.getSettings()
    return { claudeManagedAccounts, codexManagedAccounts }
  }
  const before = lists()
  try {
    return await change()
  } finally {
    const after = lists()
    if (
      after.claudeManagedAccounts !== before.claudeManagedAccounts ||
      after.codexManagedAccounts !== before.codexManagedAccounts
    ) {
      await store
        .flushPendingOrThrowAsync?.({ drainToStableGeneration: false, trackedOnly: true })
        // The change stays in memory, and the store writes it again later.
        .catch((error) => console.warn('[accounts] Could not save the account list now:', error))
    }
  }
}
