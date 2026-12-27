import { useState } from 'react'
import { KeyRound } from 'lucide-react'
import { useForkTranslate } from '@/i18n/use-fork-translate'
import { AccountRowActionButton } from '../provider-account-list'
import {
  canPasteAccountCredential,
  ClaudeApiKeyAccountDialog
} from './claude-api-key-account-dialog'
import type { AccountsPaneSectionModel } from '../accounts-pane-types'

/** Fork: opens the pasted API key or token dialog next to upstream's sign-in button. */
export function ClaudeApiKeyAddButton({
  model
}: {
  model: AccountsPaneSectionModel
}): React.JSX.Element | null {
  const forkT = useForkTranslate()
  const [open, setOpen] = useState(false)
  if (!canPasteAccountCredential(model)) {
    return null
  }
  return (
    <>
      <AccountRowActionButton
        className="size-8"
        icon={<KeyRound className="size-4" />}
        disabled={model.claudeAction !== 'idle'}
        label={forkT('accounts.claude.apiKey.add', 'Add API key or token')}
        onClick={() => setOpen(true)}
      />
      <ClaudeApiKeyAccountDialog model={model} open={open} onOpenChange={setOpen} />
    </>
  )
}
