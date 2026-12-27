import { useState } from 'react'
import { KeyRound } from 'lucide-react'
import { useForkTranslate } from '@/i18n/use-fork-translate'
import type { AccountsPaneSectionModel } from '../accounts-pane-types'
import { canPasteAccountCredential } from '../claude/claude-api-key-account-dialog'
import { AccountRowActionButton } from '../provider-account-list'
import { CodexAccessTokenDialog } from './codex-access-token-dialog'

/** Fork: opens the pasted access token dialog next to upstream's sign-in button. */
export function CodexAccessTokenAddButton({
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
        disabled={model.codexAction !== 'idle'}
        label={forkT('accounts.codex.accessToken.add', 'Add access token')}
        onClick={() => setOpen(true)}
      />
      <CodexAccessTokenDialog model={model} open={open} onOpenChange={setOpen} />
    </>
  )
}
