import type { ComponentProps } from 'react'
import { forkTranslate } from '@/i18n/fork-translate'
import type { Translate } from '@/i18n/use-translate'
import { savedClaudeCredentialOf } from '../../../../../../shared/agent-accounts/claude/claude-saved-credential'
import type { ClaudeManagedAccountSummary } from '../../../../../../shared/agent-accounts/managed-account-types'
import type { AccountCard } from '../account-card'
import type { AccountCardUsage } from '../account-card-usage'
import type { AccountRowMoreMenu } from '../account-row-more-menu'

/** Fork: what differs in the row of an account on a pasted key or token; spread last, so it wins. */
export const pastedCredentialRow = {
  /** Names the key or token where other accounts show their sign-in. */
  card(
    account: ClaudeManagedAccountSummary,
    t: Translate
  ): Partial<Pick<ComponentProps<typeof AccountCard>, 'detail'>> {
    const values = { value0: account.apiKeyHint ?? '' }
    switch (savedClaudeCredentialOf(account)) {
      case 'oauth-token':
        return {
          detail: forkTranslate(
            'accounts.claude.apiKey.tokenRow',
            'OAuth token · …{{value0}}',
            values,
            t
          )
        }
      case 'api-key':
        return {
          detail: forkTranslate('accounts.claude.apiKey.row', 'API key · …{{value0}}', values, t)
        }
      case null:
        return {}
    }
  },

  /** No plan usage is waiting to be read. */
  usage(
    account: ClaudeManagedAccountSummary
  ): Partial<Pick<ComponentProps<typeof AccountCardUsage>, 'unreadAccountId'>> {
    return savedClaudeCredentialOf(account) ? { unreadAccountId: undefined } : {}
  },

  /** There is no sign-in to renew. */
  menu(
    account: ClaudeManagedAccountSummary
  ): Partial<Pick<ComponentProps<typeof AccountRowMoreMenu>, 'signInAgain' | 'copySignInLink'>> {
    return savedClaudeCredentialOf(account)
      ? { signInAgain: undefined, copySignInLink: undefined }
      : {}
  }
}
