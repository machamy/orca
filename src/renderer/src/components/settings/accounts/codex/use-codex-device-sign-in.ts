import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { forkTranslate } from '@/i18n/fork-translate'
import { isWindowsUserAgent } from '@/app-shell/platform/user-agent-platform'
import { CODEX_LOGIN_CANCELLED_MESSAGE } from '#shared/agent-accounts/codex/codex-auth-errors'
import type {
  CodexDeviceCodeFailure,
  CodexDeviceCodePrompt
} from '#shared/agent-accounts/codex/codex-device-code'
import { createNonSecureContextUuid } from '#shared/identifiers/non-secure-context-uuid'
import type { AccountsPaneSectionModel } from '../accounts-pane-types'
import { canPasteAccountCredential } from '../claude/claude-api-key-account-dialog'
import {
  codexDeviceCodeFailureText,
  codexSignInSavedAnywayText
} from './codex-device-code-failure-text'

export type CodexDeviceSignInStatus =
  | { phase: 'starting' }
  | { phase: 'waiting'; prompt: CodexDeviceCodePrompt }
  /** The code was approved; it is too late to stop. */
  | { phase: 'saving' }
  | { phase: 'failed'; failure: CodexDeviceCodeFailure }

export type CodexDeviceSignIn = {
  /** Null while no sign-in is shown. */
  status: CodexDeviceSignInStatus | null
  start: () => void
  /** Stops the sign-in, if one runs, and closes it; does nothing while it is being saved. */
  close: () => void
  /** Stops it for a code that ran out, and says so. */
  expire: () => void
}

/** Whether this window can sign Codex in with a device code; the CLI prints none into a pipe on Windows. */
export function canUseCodexDeviceCode(
  model: Pick<AccountsPaneSectionModel, 'accountRuntime' | 'isRemoteAccountScope'>
): boolean {
  return canPasteAccountCredential(model) && !isWindowsUserAgent()
}

/** Fork: one device code sign-in of this window, for a new account or for `accountId` again. */
export function useCodexDeviceSignIn(
  { runCodexAccountAction }: Pick<AccountsPaneSectionModel, 'runCodexAccountAction'>,
  accountId?: string
): CodexDeviceSignIn {
  const [status, setStatus] = useState<CodexDeviceSignInStatus | null>(null)
  const request = useRef<string | null>(null)
  const expired = useRef(false)

  const stop = (): void => {
    if (request.current) {
      void window.api.codexDeviceCodes.cancel(request.current)
    }
  }

  const start = async (): Promise<void> => {
    const requestId = createNonSecureContextUuid()
    request.current = requestId
    expired.current = false
    setStatus({ phase: 'starting' })
    // An error the runner reports itself leaves this as it is.
    const outcome: { is: CodexDeviceCodeFailure | 'saved' } = { is: 'failed' }
    await runCodexAccountAction(accountId ? `reauth:${accountId}` : 'adding', async () => {
      const result = await window.api.codexDeviceCodes.signIn(
        requestId,
        {
          onPrompt: (prompt) => {
            if (request.current === requestId) {
              setStatus({ phase: 'waiting', prompt })
            }
          },
          onSaving: () => {
            if (request.current === requestId) {
              setStatus({ phase: 'saving' })
            }
          }
        },
        accountId
      )
      if (!result.ok) {
        outcome.is = result.failure
        // The runner says nothing about a cancelled sign-in; the reason belongs in the dialog.
        throw new Error(CODEX_LOGIN_CANCELLED_MESSAGE)
      }
      outcome.is = 'saved'
      // What the runner refreshes next must not hold the dialog open.
      if (request.current === requestId) {
        request.current = null
        setStatus(null)
      } else {
        toast.info(codexSignInSavedAnywayText(forkTranslate))
      }
      return result.state
    })
    if (outcome.is === 'saved') {
      return
    }
    if (request.current !== requestId) {
      // The dialog was closed, so this can only be said outside it.
      if (outcome.is === 'unrestored' || outcome.is === 'overtaken') {
        toast.error(codexDeviceCodeFailureText(outcome.is, forkTranslate))
      }
      return
    }
    request.current = null
    setStatus({
      phase: 'failed',
      failure: outcome.is === 'cancelled' && expired.current ? 'expired' : outcome.is
    })
  }

  // Leaving Settings takes the code off the screen, so nobody could finish this sign-in.
  useEffect(
    () => () => {
      if (request.current) {
        void window.api.codexDeviceCodes.cancel(request.current)
        request.current = null
      }
    },
    []
  )

  return {
    status,
    start: () => void start(),
    close: () => {
      if (status?.phase === 'saving') {
        return
      }
      stop()
      request.current = null
      setStatus(null)
    },
    expire: () => {
      expired.current = true
      stop()
    }
  }
}
