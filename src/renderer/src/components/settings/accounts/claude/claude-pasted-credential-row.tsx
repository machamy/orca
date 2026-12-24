import type { ComponentProps } from 'react'
import { forkTranslate } from '@/i18n/fork-translate'
import type { Translate } from '@/i18n/use-translate'
import { savedClaudeCredentialOf } from '../../../../../../shared/agent-accounts/claude/claude-saved-credential'
import type { ClaudeManagedAccountSummary } from '../../../../../../shared/agent-accounts/managed-account-types'
import type { AccountCardUsage } from '../account-card-usage'
import { AccountRowMoreMenu } from '../account-row-more-menu'
import { ClaudeAccountRowActions as UpstreamRowActions } from './claude-account-row-actions'
import { claudeAccountRowCopy as upstreamRowCopy } from './claude-account-row-copy'

function pastedCredentialLabel(account: ClaudeManagedAccountSummary, t: Translate): string | null {
  const values = { value0: account.apiKeyHint ?? '' }
  switch (savedClaudeCredentialOf(account)) {
    case 'oauth-token':
      return forkTranslate(
        'accounts.claude.apiKey.tokenRow',
        'OAuth token · …{{value0}}',
        values,
        t
      )
    case 'api-key':
      return forkTranslate('accounts.claude.apiKey.row', 'API key · …{{value0}}', values, t)
    case null:
      return null
  }
}

/** Fork: names a pasted key or token where other accounts show their sign-in. */
export function claudeAccountRowCopy(
  input: Parameters<typeof upstreamRowCopy>[0]
): ReturnType<typeof upstreamRowCopy> {
  const copy = upstreamRowCopy(input)
  return { ...copy, subtitle: pastedCredentialLabel(input.account, input.t) ?? copy.subtitle }
}

/** Fork: a pasted key or token has no sign-in to renew and is never switched to automatically. */
export function ClaudeAccountRowActions({
  account,
  ...actions
}: ComponentProps<typeof UpstreamRowActions> & {
  account: ClaudeManagedAccountSummary
}): React.JSX.Element {
  const { pause } = actions.menu
  return savedClaudeCredentialOf(account) ? (
    <AccountRowMoreMenu {...actions.menu} pause={pause?.paused ? pause : undefined} t={actions.t} />
  ) : (
    <UpstreamRowActions {...actions} />
  )
}

/** Fork: a pasted key or token has no plan usage waiting to be read. */
export function pastedCredentialUsage(
  account: ClaudeManagedAccountSummary
): Partial<Pick<ComponentProps<typeof AccountCardUsage>, 'unreadAccountId'>> {
  return savedClaudeCredentialOf(account) ? { unreadAccountId: undefined } : {}
}

/** Fork: the accounts automatic switching may move onto. */
export function withoutPastedCredentials(
  accounts: readonly ClaudeManagedAccountSummary[]
): ClaudeManagedAccountSummary[] {
  return accounts.filter((account) => !savedClaudeCredentialOf(account))
}
