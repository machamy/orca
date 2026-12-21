import { useState } from 'react'
import { KeyRound } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { AccountRowActionButton } from '../provider-account-list'
import {
  canAddClaudeApiKeyAccount,
  ClaudeApiKeyAccountDialog
} from './claude-api-key-account-dialog'
import type { AccountsPaneSectionModel } from '../accounts-pane-types'

/** Fork: opens the pasted API key or token dialog next to upstream's sign-in button. */
export function ClaudeApiKeyAddButton({
  model
}: {
  model: AccountsPaneSectionModel
}): React.JSX.Element | null {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  if (!canAddClaudeApiKeyAccount(model)) {
    return null
  }
  return (
    <>
      <AccountRowActionButton
        className="size-8"
        icon={<KeyRound className="size-4" />}
        disabled={model.claudeAction !== 'idle'}
        label={t('accounts.claude.apiKey.add', 'Add API key or token')}
        onClick={() => setOpen(true)}
      />
      <ClaudeApiKeyAccountDialog model={model} open={open} onOpenChange={setOpen} />
    </>
  )
}
