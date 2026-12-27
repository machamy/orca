import { chmod } from 'node:fs/promises'
import { join } from 'node:path'
import { spawnProcess } from '@orca/process-host'
import { createPosixGroupTermination } from '@orca/process-host/posix-group-termination'
import { signalProcessTree } from '@orca/process-host/process-tree-termination'
import type {
  CodexDeviceCodeFailure,
  CodexDeviceCodePrompt
} from '#shared/agent-accounts/codex/codex-device-code'
import { CODEX_LOGIN_CANCELLED_MESSAGE } from '#shared/agent-accounts/codex/codex-auth-errors'
import { errorMessage } from '#shared/errors/error-message'
import { isPlainRecord } from '#shared/validation/plain-record'
import { onHostShutdown } from '../../host/host-shutdown-state'
import type { SignInOutcome } from '../../telemetry/account-sign-in-telemetry'
import { isCodexSubscriptionAuth } from '../credentials/codex-account-identity'
import { readCodexAuthIdentity } from '../credentials/codex-auth-identity'
import { hasChatGptCredential } from '../credentials/codex-credential-fields'
import { CODEX_AUTH_FILE_STORE_ARGS, codexHomeReadsAuthFile } from './codex-auth-file-store'
import { DEVICE_AUTH_TIMEOUT_MS } from './codex-device-auth-prompt'
import { runCodexLoginSession } from './codex-login-session'
import { readSavedCodexLogin } from './codex-saved-login-file'

type DeviceCodeError = Exclude<CodexDeviceCodeFailure, 'cancelled' | 'superseded'>

// A paired phone shows these as they are; this computer's window has its own text for each code.
const MESSAGES: Record<DeviceCodeError, string> = {
  'not-enabled':
    'Device code sign-in is off for this ChatGPT account. Turn it on in ChatGPT security settings (in a workspace, an admin allows it), then try again.',
  refused:
    'OpenAI refused the device code sign-in. Check that it is on in ChatGPT security settings, then get a new code.',
  expired: 'The device code expired before it was approved. Get a new code.',
  unreachable: 'Codex could not reach OpenAI. Try again in a moment.',
  'cli-missing': 'The Codex CLI is missing on this computer or could not run.',
  'cli-too-old': 'The installed Codex CLI has no device code sign-in. Update it.',
  'login-disabled': 'The Codex settings (forced_login_method) don’t allow a ChatGPT sign-in.',
  'other-workspace': 'The Codex settings only allow another ChatGPT workspace.',
  'keyring-only':
    'The Codex settings (cli_auth_credentials_store) keep sign-ins out of files, where Orca needs them.',
  unrestored:
    'The sign-in could not be saved, and the account could not be put back as it was. Sign in again.',
  overtaken:
    'This sign-in was not saved. Something else changed the account meanwhile, and that change was kept.',
  failed: 'Codex could not finish the sign-in. Nothing was changed.'
}

export class CodexDeviceCodeError extends Error {
  readonly signInOutcome: SignInOutcome

  constructor(readonly failure: DeviceCodeError) {
    super(MESSAGES[failure])
    this.signInOutcome =
      failure === 'expired' ? 'timeout' : failure === 'refused' ? 'refused' : 'error'
  }
}

/** Reads why `codex login --device-auth` ended, from the message of the login session. */
export function classifyCodexDeviceCodeFailure(message: string): DeviceCodeError {
  if (/unexpected argument|unrecognized (?:option|argument)|unknown option/i.test(message)) {
    return 'cli-too-old'
  }
  if (/^codex cli (?:not found|found but could not run)/i.test(message)) {
    return 'cli-missing'
  }
  if (/device code login is not enabled/i.test(message)) {
    return 'not-enabled'
  }
  if (/chatgpt login is disabled/i.test(message)) {
    return 'login-disabled'
  }
  if (/restricted to workspace/i.test(message)) {
    return 'other-workspace'
  }
  if (/timed out after \d+ minutes/i.test(message)) {
    return 'expired'
  }
  const status = Number(/failed with status (\d{3})/i.exec(message)?.[1])
  if (status) {
    return status >= 400 && status < 500 && status !== 408 && status !== 429
      ? 'refused'
      : 'unreachable'
  }
  return /failed to request|error sending request|exchange failed|timed out/i.test(message)
    ? 'unreachable'
    : 'failed'
}

/**
 * Signs in to ChatGPT inside `home` with a code approved in any browser, and returns the auth.json
 * text it checked. Rejects with the usual cancellation when stopped, else with a CodexDeviceCodeError.
 */
export async function logInWithCodexDeviceCode(
  home: string,
  {
    signal,
    setCancel,
    onPrompt
  }: {
    signal: AbortSignal
    /** Registers the handle a later account change stops this sign-in with. */
    setCancel: (cancel: () => boolean) => void
    onPrompt: (prompt: CodexDeviceCodePrompt) => void
  }
): Promise<string> {
  if (!(await codexHomeReadsAuthFile(home))) {
    throw new CodexDeviceCodeError('keyring-only')
  }
  let cancel = (): boolean => false
  let stopProcesses = (): Promise<unknown> => Promise.resolve()
  let expiresAt = 0
  const stop = (): void => {
    // The session refuses once a login was written, but nobody waits for this one any more.
    if (!cancel()) {
      void stopProcesses()
    }
  }
  signal.addEventListener('abort', stop, { once: true })
  try {
    await runCodexLoginSession(home, {
      wslCommand: 'wsl.exe',
      spawn: ({ command, args, env, stdio }) => {
        expiresAt = Date.now() + DEVICE_AUTH_TIMEOUT_MS
        const child = spawnProcess({
          program: command,
          args: [...args, ...CODEX_AUTH_FILE_STORE_ARGS],
          env,
          stdio,
          // Its own group, so a wrapper script can't leave the real CLI waiting for the code.
          detached: true
        })
        const group = createPosixGroupTermination(child, () => {})
        stopProcesses = () => group.stop()
        // Closing the window has only asked politely by now, and Orca won't be there to force it.
        const forget = onHostShutdown(() => void signalProcessTree(child, 'SIGKILL'))
        child.once('close', () => {
          forget()
          group.close()
          stopProcesses = () => Promise.resolve()
        })
        return child
      },
      killProcessTree: async () => void (await stopProcesses()),
      setCancel: (cancelSession) => {
        cancel = cancelSession
        setCancel(cancelSession)
        if (signal.aborted) {
          cancelSession()
        }
      },
      onAuthUrl: () => {},
      deviceAuth: { onPrompt: (prompt) => onPrompt({ ...prompt, expiresAt }) }
    })
  } catch (error) {
    throw signal.aborted ? new Error(CODEX_LOGIN_CANCELLED_MESSAGE) : deviceCodeError(error)
  } finally {
    signal.removeEventListener('abort', stop)
  }
  if (signal.aborted) {
    throw new Error(CODEX_LOGIN_CANCELLED_MESSAGE)
  }
  const login = await readSavedCodexLogin(home)
  if (login === null || !isUsableChatGptLogin(login)) {
    throw new CodexDeviceCodeError('failed')
  }
  await chmod(join(home, 'auth.json'), 0o600)
  return login
}

function deviceCodeError(error: unknown): unknown {
  const message = errorMessage(error)
  if (message === CODEX_LOGIN_CANCELLED_MESSAGE) {
    return error
  }
  if (error instanceof Error && 'signInOutcome' in error && error.signInOutcome === 'timeout') {
    return new CodexDeviceCodeError('expired')
  }
  return new CodexDeviceCodeError(classifyCodexDeviceCodeFailure(message))
}

/** Whether auth.json text is a whole ChatGPT sign-in: every token, and an email to list it by. */
function isUsableChatGptLogin(login: string): boolean {
  let auth: unknown
  try {
    auth = JSON.parse(login)
  } catch {
    return false
  }
  return (
    isPlainRecord(auth) &&
    isCodexSubscriptionAuth(auth) &&
    hasChatGptCredential(auth.tokens) &&
    Boolean(readCodexAuthIdentity(login)?.email)
  )
}
