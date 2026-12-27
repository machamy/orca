import { useRef, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { toast } from 'sonner'
import type { ForkTranslate } from '@/i18n/fork-translate'
import { useForkTranslate } from '@/i18n/use-fork-translate'
import { useTranslate } from '@/i18n/use-translate'
import { openCodexAccessTokenPage } from '@/lib/provider-accounts/codex-access-token-page'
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
import { LoadingSpinner } from '../../../ui/LoadingSpinner'
import type { AccountsPaneSectionModel } from '../accounts-pane-types'
import {
  isAcceptableCodexAccessToken,
  isCodexAccessTokenLabelSecret,
  MAX_CODEX_ACCESS_TOKEN_LABEL_LENGTH,
  type CodexAccessTokenFailure
} from '#shared/agent-accounts/codex/codex-access-token'
import { createNonSecureContextUuid } from '#shared/identifiers/non-secure-context-uuid'
import { CODEX_LOGIN_CANCELLED_MESSAGE } from '#shared/agent-accounts/codex/codex-auth-errors'
import type { CodexManagedAccountSummary } from '#shared/agent-accounts/managed-account-types'
import { getManagedAccountPrimaryLabel } from '#shared/agent-accounts/managed-account-display-names'
import { codexSignInSavedAnywayText } from './codex-device-code-failure-text'
import { useReturnFocusToOpener } from './use-return-focus-to-opener'

function failureText(failure: CodexAccessTokenFailure, forkT: ForkTranslate): string {
  switch (failure) {
    case 'malformed':
      return forkT(
        'accounts.codex.accessToken.malformed',
        'This is not a complete Codex access token. It starts with at-. API keys (sk-…) and tokens from a personal browser sign-in don’t work here.'
      )
    case 'token-as-name':
      return forkT(
        'accounts.codex.accessToken.tokenAsName',
        'The name looks like a token or key. Names are shown on screen, so give the account another one.'
      )
    case 'rejected':
      return forkT(
        'accounts.codex.accessToken.rejected',
        'OpenAI refused this token. It may be expired, revoked or cut short.'
      )
    case 'unreachable':
      return forkT(
        'accounts.codex.accessToken.unreachable',
        'Codex could not reach OpenAI to check the token. Try again in a moment.'
      )
    case 'cli-missing':
      return forkT(
        'accounts.codex.accessToken.cliMissing',
        'The Codex CLI was not found on this computer. Install it, then try again.'
      )
    case 'cli-too-old':
      return forkT(
        'accounts.codex.accessToken.cliTooOld',
        'The installed Codex CLI is too old for this token. Update it to 0.138.0 or later.'
      )
    case 'login-disabled':
      return forkT(
        'accounts.codex.accessToken.loginDisabled',
        'Your Codex settings (forced_login_method) don’t allow signing in with an access token.'
      )
    case 'other-workspace':
      return forkT(
        'accounts.codex.accessToken.otherWorkspace',
        'Your Codex settings only allow another ChatGPT workspace than the one this token belongs to.'
      )
    case 'keyring-only':
      return forkT(
        'accounts.codex.accessToken.keyringOnly',
        'Your Codex settings (cli_auth_credentials_store) keep sign-ins out of files. Token accounts need "file" or "auto".'
      )
    case 'unrestored':
      return forkT(
        'accounts.codex.accessToken.unrestored',
        'Codex could not save this token, and the account could not be put back as it was. Its saved token may have changed. Replace the token again.'
      )
    case 'overtaken':
      return forkT(
        'accounts.codex.accessToken.overtaken',
        'This token was not saved. Something else changed this account’s sign-in meanwhile, and that change was kept. Check that the account works.'
      )
    case 'cancelled':
    case 'failed':
      return forkT(
        'accounts.codex.accessToken.failed',
        'Codex could not save this token. Nothing was changed.'
      )
  }
}

/** Fork: adds a Codex account from a pasted access token, or replaces the token of `account`. */
export function CodexAccessTokenDialog({
  model,
  account,
  open,
  onOpenChange
}: {
  model: Pick<AccountsPaneSectionModel, 'runCodexAccountAction'>
  account?: CodexManagedAccountSummary
  open: boolean
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  const forkT = useForkTranslate()
  const [label, setLabel] = useState('')
  const [token, setToken] = useState('')
  const [phase, setPhase] = useState<'editing' | 'checking' | 'saving'>('editing')
  const checking = phase !== 'editing'
  const [failure, setFailure] = useState<CodexAccessTokenFailure | null>(null)
  const request = useRef<string | null>(null)
  const returnFocus = useReturnFocusToOpener(open)
  const canSave = !checking && token.trim().length > 0 && (account || label.trim().length > 0)

  const close = (): void => {
    request.current = null
    onOpenChange(false)
    setLabel('')
    setToken('')
    setPhase('editing')
    setFailure(null)
  }

  const cancel = (): void => {
    if (phase === 'saving') {
      return
    }
    if (request.current) {
      void window.api.codexAccessTokens.cancel(request.current)
    }
    close()
  }

  const save = async (): Promise<void> => {
    if (!isAcceptableCodexAccessToken(token.trim())) {
      setFailure('malformed')
      return
    }
    if (!account && isCodexAccessTokenLabelSecret(label.trim(), token.trim())) {
      setFailure('token-as-name')
      return
    }
    const requestId = createNonSecureContextUuid()
    request.current = requestId
    // An error the runner reports itself leaves this as it is, and the dialog stays open.
    const outcome: { is: CodexAccessTokenFailure | 'saved' } = { is: 'failed' }
    setPhase('checking')
    setFailure(null)
    await model.runCodexAccountAction(account ? `reauth:${account.id}` : 'adding', async () => {
      const result = await window.api.codexAccessTokens.save(
        requestId,
        {
          label: account?.email ?? label,
          token,
          ...(account ? { accountId: account.id } : {})
        },
        () => {
          if (request.current === requestId) {
            setPhase('saving')
          }
        }
      )
      if (!result.ok) {
        outcome.is = result.failure
        // The runner says nothing about a cancelled sign-in; the reason belongs in this dialog.
        throw new Error(CODEX_LOGIN_CANCELLED_MESSAGE)
      }
      outcome.is = 'saved'
      // What the runner refreshes next must not hold the dialog open.
      if (request.current === requestId) {
        close()
      } else {
        toast.info(codexSignInSavedAnywayText(forkT))
      }
      return result.state
    })
    if (outcome.is === 'saved') {
      return
    }
    if (request.current !== requestId) {
      // The dialog was closed, so this can only be said outside it.
      if (outcome.is === 'unrestored' || outcome.is === 'overtaken') {
        toast.error(failureText(outcome.is, forkT))
      }
      return
    }
    request.current = null
    setPhase('editing')
    setFailure(outcome.is)
  }

  const nameRefused = failure === 'token-as-name'
  const failureNote = failure && (
    <p id="codex-access-token-failure" role="alert" className="text-xs text-destructive">
      {failureText(failure, forkT)}
    </p>
  )

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : cancel())}>
      <DialogContent className="sm:max-w-md" onCloseAutoFocus={returnFocus}>
        <DialogHeader>
          <DialogTitle>
            {account
              ? forkT(
                  'accounts.codex.accessToken.replaceTitle',
                  'Replace the token of {{value0}}',
                  {
                    value0: getManagedAccountPrimaryLabel(account)
                  }
                )
              : forkT('accounts.codex.accessToken.title', 'Add a Codex access token')}
          </DialogTitle>
          <DialogDescription>
            {forkT(
              'accounts.codex.accessToken.description',
              'Only Codex access tokens made in a ChatGPT Business or Enterprise workspace work here. Tokens from a personal Plus or Pro browser sign-in don’t. Usage counts toward the workspace of whoever made the token.'
            )}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (canSave) {
              void save()
            }
          }}
        >
          {!account && (
            <div className="space-y-1.5">
              <Label htmlFor="codex-access-token-label">
                {forkT('accounts.codex.accessToken.label', 'Name')}
              </Label>
              <Input
                id="codex-access-token-label"
                value={label}
                maxLength={MAX_CODEX_ACCESS_TOKEN_LABEL_LENGTH}
                disabled={checking}
                onChange={(event) => {
                  setLabel(event.target.value)
                  setFailure(null)
                }}
                placeholder={forkT('accounts.codex.accessToken.labelPlaceholder', 'Team token')}
                aria-invalid={nameRefused}
                aria-describedby={nameRefused ? 'codex-access-token-failure' : undefined}
              />
              {nameRefused && failureNote}
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="codex-access-token-value">
              {forkT('accounts.codex.accessToken.token', 'Access token')}
            </Label>
            <Input
              id="codex-access-token-value"
              type="password"
              value={token}
              spellCheck={false}
              autoComplete="off"
              disabled={checking}
              onChange={(event) => {
                setToken(event.target.value)
                setFailure(null)
              }}
              placeholder={forkT('accounts.codex.accessToken.tokenPlaceholder', 'at-…')}
              aria-invalid={failure !== null && !nameRefused}
              aria-describedby={failure && !nameRefused ? 'codex-access-token-failure' : undefined}
            />
            {!nameRefused && failureNote}
          </div>
          <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
            <li>
              {forkT(
                'accounts.codex.accessToken.noteExpiry',
                'Tokens are not renewed automatically, and Codex doesn’t report when one expires. When it stops working, make a new one and replace it from the account’s menu.'
              )}
            </li>
            <li>
              {forkT(
                'accounts.codex.accessToken.noteSwitching',
                'Automatic switching never moves to this account, and a single chat can’t be moved to it. Select it yourself.'
              )}
            </li>
            <li>
              {forkT(
                'accounts.codex.accessToken.noteStorage',
                'It works on this computer only, not in WSL or on remote hosts. The token is kept in a file only you can read. Removing the account deletes the file but doesn’t revoke the token in ChatGPT.'
              )}
            </li>
          </ul>
          <Button
            type="button"
            variant="link-quiet"
            size="inlineText"
            onClick={() => openCodexAccessTokenPage()}
          >
            {forkT('accounts.codex.accessToken.openPage', 'Create or revoke tokens in ChatGPT')}
            <ExternalLink className="size-3" />
          </Button>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={phase === 'saving'}
              onClick={cancel}
            >
              {t('auto.components.settings.AccountsPane.dbb9626ed1', 'Cancel')}
            </Button>
            <Button type="submit" size="sm" disabled={!canSave}>
              {checking && <LoadingSpinner className="size-3.5" />}
              {phase === 'saving'
                ? forkT('accounts.codex.saving', 'Saving…')
                : phase === 'checking'
                  ? forkT('accounts.codex.accessToken.checking', 'Checking the token…')
                  : t('auto.components.settings.AccountsPane.590a3130f9', 'Save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
