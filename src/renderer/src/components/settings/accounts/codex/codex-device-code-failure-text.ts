import type { ForkTranslate } from '@/i18n/fork-translate'
import type { CodexDeviceCodeFailure } from '#shared/agent-accounts/codex/codex-device-code'

export function codexDeviceCodeFailureText(
  failure: CodexDeviceCodeFailure,
  forkT: ForkTranslate
): string {
  switch (failure) {
    case 'not-enabled':
      return forkT(
        'accounts.codex.deviceCode.notEnabled',
        'Device code sign-in is off for this ChatGPT account. Turn it on in ChatGPT security settings, or ask your workspace admin, then get a new code.'
      )
    case 'refused':
      return forkT(
        'accounts.codex.deviceCode.refused',
        'OpenAI refused the device code sign-in. Check that it is on in ChatGPT security settings, then get a new code.'
      )
    case 'expired':
      return forkT(
        'accounts.codex.deviceCode.expired',
        'The code expired before it was approved. Get a new one.'
      )
    case 'unreachable':
      return forkT(
        'accounts.codex.deviceCode.unreachable',
        'Codex could not reach OpenAI. Try again in a moment.'
      )
    case 'cli-missing':
      return forkT(
        'accounts.codex.deviceCode.cliMissing',
        'The Codex CLI is missing on this computer or could not run. Install it, then try again.'
      )
    case 'cli-too-old':
      return forkT(
        'accounts.codex.deviceCode.cliTooOld',
        'The installed Codex CLI has no device code sign-in. Update it, then try again.'
      )
    case 'login-disabled':
      return forkT(
        'accounts.codex.deviceCode.loginDisabled',
        'Your Codex settings (forced_login_method) don’t allow signing in with ChatGPT.'
      )
    case 'other-workspace':
      return forkT(
        'accounts.codex.deviceCode.otherWorkspace',
        'Your Codex settings only allow another ChatGPT workspace than the one you signed in to.'
      )
    case 'keyring-only':
      return forkT(
        'accounts.codex.deviceCode.keyringOnly',
        'Your Codex settings (cli_auth_credentials_store) keep sign-ins out of files. Orca accounts need "file" or "auto".'
      )
    case 'other-account':
      return forkT(
        'accounts.codex.deviceCode.otherAccount',
        'You approved it with another ChatGPT account, so this account keeps its sign-in. Add that one as a new account.'
      )
    case 'unclear-account':
      return forkT(
        'accounts.codex.deviceCode.unclearAccount',
        'Orca could not tell whether that was the same ChatGPT account, so this account keeps its sign-in. Sign in again with the browser, or add a new account.'
      )
    case 'superseded':
      return forkT(
        'accounts.codex.deviceCode.superseded',
        'Another account change stopped this sign-in. Get a new code to go on.'
      )
    case 'unrestored':
      return forkT(
        'accounts.codex.deviceCode.unrestored',
        'The sign-in could not be saved, and the account could not be put back as it was. Sign in again.'
      )
    case 'overtaken':
      return forkT(
        'accounts.codex.deviceCode.overtaken',
        'This sign-in was not saved. Something else changed the account meanwhile, and that change was kept. Check that the account works.'
      )
    case 'cancelled':
    case 'failed':
      return forkT(
        'accounts.codex.deviceCode.failed',
        'Codex could not finish the sign-in. Nothing was changed.'
      )
  }
}

/** For a cancel, of a device code or a token, that came after the account was saved. */
export function codexSignInSavedAnywayText(forkT: ForkTranslate): string {
  return forkT(
    'accounts.codex.savedAnyway',
    'It was too late to cancel: the account was already saved with the new sign-in.'
  )
}
