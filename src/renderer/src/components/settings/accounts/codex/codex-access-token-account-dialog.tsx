import { useEffect, useState } from 'react'
import { KeyRound } from 'lucide-react'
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
import { AccountRowActionButton } from '../provider-account-list'
import type { AccountsPaneSectionModel } from '../accounts-pane-types'

type DialogTarget = { kind: 'add' } | { kind: 'reauth'; accountId: string; label: string }

const reauthRequests = new Set<(target: DialogTarget) => void>()

/** Fork: the token is passed to this device's Codex CLI, so remote owners and WSL keep using sign-in. */
export function canUseCodexAccessToken(
  model: Pick<AccountsPaneSectionModel, 'accountRuntime' | 'isRemoteAccountScope'>
): boolean {
  return !model.isRemoteAccountScope && model.accountRuntime.runtime === 'host'
}

/** Opens the token dialog for an access-token row; false when no dialog is mounted to take it. */
export function requestCodexAccessTokenReauth(accountId: string, label: string): boolean {
  for (const listener of reauthRequests) {
    listener({ kind: 'reauth', accountId, label })
  }
  return reauthRequests.size > 0
}

/** Fork: adds a ChatGPT workspace access token as a Codex account, next to upstream's sign-in button. */
export function CodexAccessTokenAddButton({
  model
}: {
  model: AccountsPaneSectionModel
}): React.JSX.Element | null {
  const t = useTranslate()
  const [target, setTarget] = useState<DialogTarget | null>(null)
  const enabled = canUseCodexAccessToken(model)
  useEffect(() => {
    if (!enabled) {
      return
    }
    reauthRequests.add(setTarget)
    return () => {
      reauthRequests.delete(setTarget)
    }
  }, [enabled])
  if (!enabled) {
    return null
  }
  return (
    <>
      <AccountRowActionButton
        className="size-8"
        icon={<KeyRound className="size-4" />}
        disabled={model.codexAction !== 'idle'}
        label={t('accounts.codex.accessToken.add', 'Add access token')}
        onClick={() => setTarget({ kind: 'add' })}
      />
      <CodexAccessTokenAccountDialog
        model={model}
        target={target}
        onClose={() => setTarget(null)}
      />
    </>
  )
}

export function CodexAccessTokenAccountDialog({
  model,
  target,
  onClose
}: {
  model: Pick<AccountsPaneSectionModel, 'runCodexAccountAction'>
  target: DialogTarget | null
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [label, setLabel] = useState('')
  const [accessToken, setAccessToken] = useState('')
  const reauth = target?.kind === 'reauth' ? target : null
  const canSave = (reauth !== null || label.trim().length > 0) && accessToken.trim().length > 0

  const close = (): void => {
    setLabel('')
    setAccessToken('')
    onClose()
  }

  const submit = (): void => {
    if (!canSave) {
      return
    }
    const token = accessToken
    const name = label
    close()
    if (reauth) {
      void model.runCodexAccountAction(`reauth:${reauth.accountId}`, () =>
        window.api.codexAccounts.reauthenticateWithAccessToken({
          accountId: reauth.accountId,
          accessToken: token
        })
      )
      return
    }
    void model.runCodexAccountAction('adding', () =>
      window.api.codexAccounts.addAccessToken({ label: name, accessToken: token })
    )
  }

  return (
    <Dialog open={target !== null} onOpenChange={(next) => (next ? undefined : close())}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {reauth
              ? t('accounts.codex.accessToken.reauthTitle', 'Sign {{value0}} in with a new token', {
                  value0: reauth.label
                })
              : t('accounts.codex.accessToken.title', 'Add a Codex access token')}
          </DialogTitle>
          <DialogDescription>
            {t(
              'accounts.codex.accessToken.description',
              'Paste an access token you created in your ChatGPT Business or Enterprise workspace. Orca hands it to `codex login --with-access-token`, which saves the sign-in in this account’s own Codex folder. Orca keeps no other copy.'
            )}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            submit()
          }}
        >
          {reauth ? null : (
            <div className="space-y-1.5">
              <Label htmlFor="codex-access-token-label">
                {t('accounts.codex.accessToken.label', 'Name')}
              </Label>
              <Input
                id="codex-access-token-label"
                value={label}
                maxLength={60}
                onChange={(event) => setLabel(event.target.value)}
                placeholder={t('accounts.codex.accessToken.labelPlaceholder', 'Work access token')}
              />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="codex-access-token-value">
              {t('accounts.codex.accessToken.token', 'Access token')}
            </Label>
            <Input
              id="codex-access-token-value"
              type="password"
              value={accessToken}
              spellCheck={false}
              autoComplete="off"
              onChange={(event) => setAccessToken(event.target.value)}
            />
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
