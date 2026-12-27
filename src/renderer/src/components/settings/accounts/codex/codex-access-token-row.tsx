import { type ComponentProps, useState } from 'react'
import { KeyRound } from 'lucide-react'
import { forkTranslate } from '@/i18n/fork-translate'
import { useForkTranslate } from '@/i18n/use-fork-translate'
import { isCodexAccessTokenAccount } from '../../../../../../shared/agent-accounts/codex/codex-access-token'
import type { CodexManagedAccountSummary } from '../../../../../../shared/agent-accounts/managed-account-types'
import { getObservedAccountUsage } from '../../../../../../shared/agent-usage/rate-limits/account-usage-observations'
import { Button } from '../../../ui/button'
import { getProviderAccountRuntime } from '../../../provider-accounts/provider-account-visibility'
import { AccountRowMoreMenu } from '../account-row-more-menu'
import type { AccountsPaneSectionModel } from '../accounts-pane-types'
import { canPasteAccountCredential } from '../claude/claude-api-key-account-dialog'
import { joinAccountDetails } from '../scope/accounts-pane-runtime'
import { CodexAccessTokenDialog } from './codex-access-token-dialog'
import { CodexAccountRowActions as UpstreamRowActions } from './codex-account-row-actions'
import { codexAccountRowCopy as upstreamRowCopy } from './codex-account-row-copy'

// Codex answers this when it could not load the login: OpenAI refused the token or was out of reach.
const TOKEN_NOT_ACCEPTED = /codex account authentication required/i

/** Fork: says the account runs on a token, which its given name doesn't. */
export function codexAccountRowCopy(
  input: Parameters<typeof upstreamRowCopy>[0]
): ReturnType<typeof upstreamRowCopy> {
  const copy = upstreamRowCopy(input)
  return isCodexAccessTokenAccount(input.account)
    ? {
        ...copy,
        subtitle: joinAccountDetails([
          forkTranslate('accounts.codex.accessToken.row', 'Access token', undefined, input.t),
          copy.subtitle
        ])
      }
    : copy
}

/** Fork: a token account gets a new token where other accounts sign in again, and is never switched to automatically. */
export function CodexAccountRowActions({
  account,
  model,
  ...actions
}: ComponentProps<typeof UpstreamRowActions> & {
  account: CodexManagedAccountSummary
  model: AccountsPaneSectionModel
}): React.JSX.Element {
  const forkT = useForkTranslate()
  const [open, setOpen] = useState(false)
  if (!isCodexAccessTokenAccount(account)) {
    return <UpstreamRowActions {...actions} />
  }
  const { menu, signIn, identity, t } = actions
  const usage = getObservedAccountUsage(model.codexAccountUsage, {
    accountId: account.id,
    ...getProviderAccountRuntime(account)
  })
  const notAccepted =
    usage?.status === 'error' &&
    usage.updatedAt >= account.lastAuthenticatedAt &&
    TOKEN_NOT_ACCEPTED.test(usage.error ?? '')
  const canReplace = canPasteAccountCredential(model)
  const label = forkT('accounts.codex.accessToken.replace', 'Replace token')
  return (
    <>
      {canReplace && (signIn.required || notAccepted) && (
        <Button
          type="button"
          size="toolbar"
          variant="outline"
          aria-label={`${label} · ${identity}`}
          disabled={signIn.disabled}
          onClick={() => setOpen(true)}
        >
          <KeyRound className="@max-[250px]:hidden" />
          {label}
        </Button>
      )}
      <AccountRowMoreMenu
        {...menu}
        pause={menu.pause?.paused ? menu.pause : undefined}
        signInAgain={
          canReplace
            ? {
                label,
                disabled: signIn.disabled,
                pending: signIn.pending,
                onSignInAgain: () => setOpen(true)
              }
            : undefined
        }
        t={t}
      />
      <CodexAccessTokenDialog model={model} account={account} open={open} onOpenChange={setOpen} />
    </>
  )
}
