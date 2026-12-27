import { toast } from 'sonner'
import { forkTranslate } from '@/i18n/fork-translate'
import { appStoreActions } from '@/store/actions'
import { useAppStore } from '@/store/index'
import { isCodexAccessTokenAccount } from '#shared/agent-accounts/codex/codex-access-token'

/** Fork: whether `accountId` runs on an access token; then it has no sign-in, and a toast leads to replacing the token. */
export function refuseCodexTokenAccountSignIn(accountId: string): boolean {
  // Settings, because the status bar's own account list leaves out how an account signs in.
  const account = useAppStore
    .getState()
    .settings?.codexManagedAccounts?.find((entry) => entry.id === accountId)
  if (!account || !isCodexAccessTokenAccount(account)) {
    return false
  }
  toast.error(
    forkTranslate(
      'accounts.codex.accessToken.noSignIn',
      'This account runs on an access token, so there is no sign-in.'
    ),
    {
      description: forkTranslate(
        'accounts.codex.accessToken.noSignInHint',
        'Make a new token in ChatGPT, then use Replace token on the account’s menu.'
      ),
      action: {
        label: forkTranslate('accounts.codex.accessToken.openAccounts', 'Open accounts'),
        onClick: () => {
          appStoreActions.openSettingsTarget({
            pane: 'accounts',
            repoId: null,
            sectionId: 'accounts-codex',
            hostScope: { kind: 'local' }
          })
          appStoreActions.openSettingsPage()
        }
      }
    }
  )
  return true
}
