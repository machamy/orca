import { useState } from 'react'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { useForkTranslate } from '@/i18n/use-fork-translate'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '../../../ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '../../../ui/dialog'
import { Input } from '../../../ui/input'
import { Label } from '../../../ui/label'
import type { AccountsPaneSectionModel } from '../accounts-pane-types'
import { isAcceptableClaudeCredential } from '../../../../../../shared/agent-accounts/claude/claude-saved-credential'

/** A pasted credential is stored on this device, so web clients, remote owners and WSL distros keep using sign-in. */
export function canPasteAccountCredential(
  model: Pick<AccountsPaneSectionModel, 'accountRuntime' | 'isRemoteAccountScope'>
): boolean {
  return (
    !isWebClientLocation() && !model.isRemoteAccountScope && model.accountRuntime.runtime === 'host'
  )
}

/** Fork: adds an Anthropic API key or `claude setup-token` OAuth token as a switchable Claude account. */
export function ClaudeApiKeyAccountDialog({
  model,
  open,
  onOpenChange
}: {
  model: Pick<AccountsPaneSectionModel, 'runClaudeAccountAction'>
  open: boolean
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  const forkT = useForkTranslate()
  const [label, setLabel] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [refused, setRefused] = useState(false)
  const canSave = label.trim().length > 0 && apiKey.trim().length > 0

  const close = (): void => {
    onOpenChange(false)
    setLabel('')
    setApiKey('')
    setRefused(false)
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {forkT('accounts.claude.apiKey.title', 'Add a Claude API key or OAuth token')}
          </DialogTitle>
          <DialogDescription>
            {forkT(
              'accounts.claude.apiKey.description',
              'Paste an Anthropic API key or a token from `claude setup-token`. An API key bills its Console organization, and an OAuth token uses its Claude subscription. Both stay on this device: a Mac keeps the key in its keychain, and anything else goes into a file that only you can read.'
            )}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (!canSave) {
              return
            }
            if (!isAcceptableClaudeCredential(apiKey.trim())) {
              setRefused(true)
              return
            }
            const account = { label, apiKey }
            close()
            void model.runClaudeAccountAction('adding', () => window.api.claudeApiKeys.add(account))
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="claude-api-key-label">
              {forkT('accounts.claude.apiKey.label', 'Name')}
            </Label>
            <Input
              id="claude-api-key-label"
              value={label}
              maxLength={60}
              onChange={(event) => setLabel(event.target.value)}
              placeholder={forkT('accounts.claude.apiKey.labelPlaceholder', 'Team API key')}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="claude-api-key-value">
              {forkT('accounts.claude.apiKey.key', 'API key or OAuth token')}
            </Label>
            <Input
              id="claude-api-key-value"
              type="password"
              value={apiKey}
              spellCheck={false}
              autoComplete="off"
              onChange={(event) => {
                setApiKey(event.target.value)
                setRefused(false)
              }}
              placeholder={forkT('accounts.claude.apiKey.keyPlaceholder', 'sk-ant-…')}
              aria-invalid={refused}
              aria-describedby={refused ? 'claude-api-key-refused' : undefined}
            />
            {refused && (
              <p id="claude-api-key-refused" role="alert" className="text-xs text-destructive">
                {forkT(
                  'accounts.claude.apiKey.refused',
                  'This is not a complete API key or token. Paste it again.'
                )}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" size="sm" onClick={close}>
              {t('auto.components.settings.AccountsPane.dbb9626ed1', 'Cancel')}
            </Button>
            <Button type="submit" size="sm" disabled={!canSave}>
              {t('auto.components.settings.AccountsPane.590a3130f9', 'Save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
