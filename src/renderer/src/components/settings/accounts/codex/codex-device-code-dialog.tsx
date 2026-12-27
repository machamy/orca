import { useEffect, useState, type ReactNode } from 'react'
import { ExternalLink } from 'lucide-react'
import { CopyTextButton } from '@/components/clipboard/CopyTextButton'
import { useRetryCountdownSeconds } from '@/components/native-chat/messages/reasoning/use-retry-countdown-seconds'
import { useForkTranslate } from '@/i18n/use-fork-translate'
import { useTranslate } from '@/i18n/use-translate'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import {
  CODEX_DEVICE_CODE_PAGE_URL,
  type CodexDeviceCodePrompt
} from '#shared/agent-accounts/codex/codex-device-code'
import type { CodexManagedAccountSummary } from '#shared/agent-accounts/managed-account-types'
import { getManagedAccountPrimaryLabel } from '#shared/agent-accounts/managed-account-display-names'
import { Button } from '../../../ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '../../../ui/dialog'
import { LoadingSpinner } from '../../../ui/LoadingSpinner'
import { codexDeviceCodeFailureText } from './codex-device-code-failure-text'
import type { CodexDeviceSignIn } from './use-codex-device-sign-in'
import { useReturnFocusToOpener } from './use-return-focus-to-opener'

const SLOW_CODE_MS = 20_000

/** Fork: shows the page and the code of a device code sign-in until it is approved, stopped or fails. */
export function CodexDeviceCodeDialog({
  signIn,
  account
}: {
  signIn: CodexDeviceSignIn
  account?: CodexManagedAccountSummary
}): React.JSX.Element {
  const t = useTranslate()
  const forkT = useForkTranslate()
  const { status } = signIn
  const returnFocus = useReturnFocusToOpener(status !== null)
  return (
    <Dialog open={status !== null} onOpenChange={(open) => !open && signIn.close()}>
      <DialogContent
        className="sm:max-w-md"
        // Coming back from the browser with a click beside the dialog must not throw the code away.
        onInteractOutside={(event) => event.preventDefault()}
        onCloseAutoFocus={returnFocus}
      >
        <DialogHeader>
          <DialogTitle>
            {account
              ? forkT('accounts.codex.deviceCode.againTitle', 'Sign in again to {{value0}}', {
                  value0: getManagedAccountPrimaryLabel(account)
                })
              : forkT('accounts.codex.deviceCode.title', 'Sign in to Codex with a device code')}
          </DialogTitle>
          <DialogDescription>
            {account
              ? forkT(
                  'accounts.codex.deviceCode.againDescription',
                  'Approve it with the same ChatGPT account in any browser, on this computer or another device. The current sign-in stays until then.'
                )
              : forkT(
                  'accounts.codex.deviceCode.description',
                  'Approve it in any browser, on this computer or another device, and the account is added here. Personal Plus and Pro accounts work too.'
                )}
          </DialogDescription>
        </DialogHeader>
        {status?.phase === 'waiting' ? (
          <WaitingSteps prompt={status.prompt} onExpired={signIn.expire} />
        ) : status?.phase === 'failed' ? (
          <p role="alert" className="text-sm text-destructive">
            {codexDeviceCodeFailureText(status.failure, forkT)}
          </p>
        ) : status?.phase === 'saving' ? (
          <WaitingLine>{forkT('accounts.codex.saving', 'Saving…')}</WaitingLine>
        ) : (
          <GettingCode />
        )}
        <p className="text-xs text-muted-foreground">
          {forkT(
            'accounts.codex.deviceCode.enableFirst',
            'Device code sign-in has to be on first: in ChatGPT security settings for a personal account, or in the workspace permissions an admin manages.'
          )}
        </p>
        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={status?.phase === 'saving'}
            onClick={signIn.close}
          >
            {t('auto.components.settings.AccountsPane.dbb9626ed1', 'Cancel')}
          </Button>
          {status?.phase === 'failed' && (
            <Button type="button" size="sm" onClick={signIn.start}>
              {forkT('accounts.codex.deviceCode.newCode', 'Get a new code')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function GettingCode(): React.JSX.Element {
  const forkT = useForkTranslate()
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_CODE_MS)
    return () => clearTimeout(timer)
  }, [])
  return (
    <div className="space-y-2">
      <WaitingLine>{forkT('accounts.codex.deviceCode.starting', 'Getting a code…')}</WaitingLine>
      {slow && (
        <p className="text-sm text-foreground">
          {forkT(
            'accounts.codex.deviceCode.slow',
            'No code yet. If none appears, cancel and sign in with the browser instead, or update the Codex CLI.'
          )}
        </p>
      )}
    </div>
  )
}

function WaitingSteps({
  prompt,
  onExpired
}: {
  prompt: CodexDeviceCodePrompt
  onExpired: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const forkT = useForkTranslate()
  const seconds = useRetryCountdownSeconds(prompt.expiresAt)
  const left = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
  // After sleep the CLI may still be counting a code that ran out by the clock.
  useEffect(() => {
    if (seconds === 0) {
      onExpired()
    }
  }, [seconds, onExpired])
  return (
    <div className="space-y-4">
      <Step n={1} title={forkT('accounts.codex.deviceCode.openStep', 'Open this page and sign in')}>
        {prompt.url === CODEX_DEVICE_CODE_PAGE_URL ? (
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate rounded bg-muted px-2 py-1 font-mono text-xs text-foreground select-text">
              {CODEX_DEVICE_CODE_PAGE_URL}
            </span>
            <CopyTextButton
              variant="outline"
              text={CODEX_DEVICE_CODE_PAGE_URL}
              label={t('accounts.hostSignIn.copyLink', 'Copy link')}
            />
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => openAppHttpLink(CODEX_DEVICE_CODE_PAGE_URL, { destination: 'system' })}
            >
              <ExternalLink />
              {t('accounts.hostSignIn.open', 'Open')}
            </Button>
          </div>
        ) : (
          <>
            <p className="rounded bg-muted px-2 py-1 font-mono text-xs break-all text-foreground select-text">
              {prompt.url}
            </p>
            <p className="text-xs text-muted-foreground">
              {forkT(
                'accounts.codex.deviceCode.unknownPage',
                'This isn’t the page Orca knows ({{value0}}), so it can’t be opened or copied with a button here. Make sure it is OpenAI’s device sign-in page before you type it into a browser.',
                { value0: CODEX_DEVICE_CODE_PAGE_URL }
              )}
            </p>
          </>
        )}
      </Step>
      <Step n={2} title={forkT('accounts.codex.deviceCode.codeStep', 'Enter this code there')}>
        <div className="flex items-center gap-2 rounded-md border border-border bg-muted/30 px-3 py-3">
          <span className="min-w-0 flex-1 text-center font-mono text-2xl font-semibold tracking-widest text-foreground select-all">
            {prompt.userCode}
          </span>
          <CopyTextButton
            variant="outline"
            text={prompt.userCode}
            label={t('accounts.hostSignIn.copyCode', 'Copy code')}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          {forkT(
            'accounts.codex.deviceCode.keepPrivate',
            'Whoever enters this code signs this computer in. Don’t share it.'
          )}
        </p>
      </Step>
      <WaitingLine>
        {forkT('accounts.codex.deviceCode.waiting', 'Waiting for approval')}
        <span role="timer" className="ml-auto tabular-nums">
          {forkT('accounts.codex.deviceCode.timeLeft', '{{value0}} left', { value0: left })}
        </span>
      </WaitingLine>
    </div>
  )
}

function Step({
  n,
  title,
  children
}: {
  n: number
  title: string
  children: ReactNode
}): React.JSX.Element {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm font-medium">
        <span className="flex size-5 shrink-0 items-center justify-center rounded-full border border-border text-xs text-muted-foreground">
          {n}
        </span>
        {title}
      </div>
      {children}
    </div>
  )
}

function WaitingLine({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <LoadingSpinner className="size-3.5" />
      {children}
    </div>
  )
}
