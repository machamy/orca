import { useEffect, useRef } from 'react'
import type { GlobalSettings } from '#shared/settings/global-settings-types'

/** Fork: rereads this computer's accounts when a phone, the CLI, another window or a login file
 *  changed them. Remote owners already stream theirs. */
export function useRosterFollowsChanges(
  { reloadRoster }: { reloadRoster: () => void },
  settings: GlobalSettings,
  isRemoteAccountScope: boolean
): void {
  const saved = JSON.stringify([
    settings.activeCodexManagedAccountId,
    settings.activeCodexManagedAccountIdsByRuntime,
    settings.codexManagedAccounts,
    settings.activeClaudeManagedAccountId,
    settings.activeClaudeManagedAccountIdsByRuntime,
    settings.claudeManagedAccounts
  ])
  const shown = useRef(saved)
  const reload = useRef(reloadRoster)
  useEffect(() => {
    reload.current = reloadRoster
  })

  useEffect(() => {
    if (shown.current !== saved) {
      shown.current = saved
      if (!isRemoteAccountScope) {
        reload.current()
      }
    }
  }, [saved, isRemoteAccountScope])

  // Signing in or out in a terminal changes only a file, which no setting reports.
  useEffect(() => {
    if (isRemoteAccountScope) {
      return
    }
    const onFocus = () => reload.current()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [isRemoteAccountScope])
}
