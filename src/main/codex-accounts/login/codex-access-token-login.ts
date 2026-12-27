import { chmod, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { runProcess } from '@orca/process-host'
import {
  isCodexPersonalAccessToken,
  type CodexAccessTokenFailure
} from '#shared/agent-accounts/codex/codex-access-token'
import { isPlainRecord } from '#shared/validation/plain-record'
import { withCliRuntimeOnPathAsync } from '#shared/shell/command-resolution/node-cli-command-async-resolution'
import { resolveCodexCommandAsync } from '../../codex-cli/command'
import { readCodexTopLevelString } from '../../codex/configuration/toml/config-toml-top-level-string'
import { resolveStoredAuthMode } from '../credentials/codex-account-identity'
import { readSavedCodexLogin } from './codex-saved-login-file'

const LOGIN_TIMEOUT_MS = 60_000
const MAX_OUTPUT_BYTES = 8_192
// The file store is forced: a token in the OS keyring would outlive its account.
const LOGIN_ARGS = ['login', '--with-access-token', '-c', 'cli_auth_credentials_store=file']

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
  await assertHomeReadsAuthFile(home)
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
      terminationBarrier: true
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

async function assertHomeReadsAuthFile(home: string): Promise<void> {
  const config = await readFile(join(home, 'config.toml'), 'utf8').catch(() => '')
  const store = readCodexTopLevelString(config, 'cli_auth_credentials_store')
  if (store && store !== 'file' && store !== 'auto') {
    throw new CodexAccessTokenError('keyring-only')
  }
}
