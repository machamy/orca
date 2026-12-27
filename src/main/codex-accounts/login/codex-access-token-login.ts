import { chmod } from 'node:fs/promises'
import { join } from 'node:path'
import { runProcess, spawnProcess } from '@orca/process-host'
import type { LaunchedProcess, ProcessSpec } from '@orca/process-host/process-spec'
import {
  isCodexPersonalAccessToken,
  type CodexAccessTokenFailure
} from '#shared/agent-accounts/codex/codex-access-token'
import { isPlainRecord } from '#shared/validation/plain-record'
import { withCliRuntimeOnPathAsync } from '#shared/shell/command-resolution/node-cli-command-async-resolution'
import { resolveCodexCommandAsync } from '../../codex-cli/command'
import { resolveStoredAuthMode } from '../credentials/codex-account-identity'
import { CODEX_AUTH_FILE_STORE_ARGS, codexHomeReadsAuthFile } from './codex-auth-file-store'
import { ownCodexLoginGroup } from './codex-login-process-group'
import { readSavedCodexLogin } from './codex-saved-login-file'

const LOGIN_TIMEOUT_MS = 60_000
const MAX_OUTPUT_BYTES = 8_192
const LOGIN_ARGS = ['login', '--with-access-token', ...CODEX_AUTH_FILE_STORE_ARGS]

export class CodexAccessTokenError extends Error {
  constructor(readonly failure: CodexAccessTokenFailure) {
    super(`Codex access token sign-in failed: ${failure}`)
  }
}

/** Reads why `codex login --with-access-token` refused, from its output. */
export function classifyCodexAccessTokenOutput(
  output: string,
  token: string
): CodexAccessTokenFailure {
  if (/unexpected argument|unrecognized (?:option|argument)|unknown option/i.test(output)) {
    return 'cli-too-old'
  }
  if (/agent identity JWT/i.test(output)) {
    // Codex before 0.138 reads every token as the older JWT kind.
    return isCodexPersonalAccessToken(token) ? 'cli-too-old' : 'malformed'
  }
  if (/access token login is disabled/i.test(output)) {
    return 'login-disabled'
  }
  if (/restricted to workspace/i.test(output)) {
    return 'other-workspace'
  }
  const status = Number(/failed with status (\d{3})/i.exec(output)?.[1])
  if (status) {
    return status >= 400 && status < 500 && status !== 408 && status !== 429
      ? 'rejected'
      : 'unreachable'
  }
  return /failed to request|error sending request|timed out/i.test(output)
    ? 'unreachable'
    : 'failed'
}

/** Has the Codex CLI check the token and save it in `home`; returns that login, or throws. The token travels only over stdin. */
export async function logInWithCodexAccessToken(
  home: string,
  token: string,
  signal: AbortSignal
): Promise<string> {
  if (!(await codexHomeReadsAuthFile(home))) {
    throw new CodexAccessTokenError('keyring-only')
  }
  const program = await resolveCodexCommandAsync()
  const env = await withCliRuntimeOnPathAsync(program, {
    ...process.env,
    CODEX_HOME: home,
    CODEX_ACCESS_TOKEN: undefined
  })
  const result = await runProcess(
    {
      program,
      args: LOGIN_ARGS,
      env,
      input: `${token}\n`,
      timeoutMs: LOGIN_TIMEOUT_MS,
      maxOutputBytes: MAX_OUTPUT_BYTES,
      signal,
      // The caller deletes the home next, so nothing that could still write there may be left.
      terminationBarrier: true,
      ...(process.platform === 'win32' ? {} : { launch: launchOwned })
    },
    'tail'
  ).catch((error: NodeJS.ErrnoException) => {
    throw new CodexAccessTokenError(error.code === 'ENOENT' ? 'cli-missing' : 'failed')
  })
  if (signal.aborted) {
    throw new CodexAccessTokenError('cancelled')
  }
  if (result.timedOut) {
    throw new CodexAccessTokenError('unreachable')
  }
  if (result.code !== 0) {
    throw new CodexAccessTokenError(
      classifyCodexAccessTokenOutput(`${result.stdout}\n${result.stderr}`, token)
    )
  }
  const login = await readSavedCodexLogin(home)
  if (login === null || !isLoginWithCodexAccessToken(login, token)) {
    throw new CodexAccessTokenError('failed')
  }
  await chmod(join(home, 'auth.json'), 0o600)
  return login
}

function launchOwned(spec: ProcessSpec): LaunchedProcess {
  const child = spawnProcess(spec)
  return { child, withdrawPendingLaunch: () => {}, ownedGroup: ownCodexLoginGroup(child) }
}

/** Whether auth.json text is the login the Codex CLI saves for `token`: both kinds are kept as they were given. */
function isLoginWithCodexAccessToken(login: string, token: string): boolean {
  let auth: unknown
  try {
    auth = JSON.parse(login)
  } catch {
    return false
  }
  const [mode, saved] = isCodexPersonalAccessToken(token)
    ? ['personalAccessToken', 'personal_access_token']
    : ['agentIdentity', 'agent_identity']
  return isPlainRecord(auth) && resolveStoredAuthMode(auth) === mode && auth[saved] === token
}
