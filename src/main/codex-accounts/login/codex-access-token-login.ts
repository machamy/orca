import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  isCodexPersonalAccessToken,
  type CodexAccessTokenFailure
} from '../../../shared/agent-accounts/codex/codex-access-token'
import { withCliRuntimeOnPath } from '../../../shared/shell/command-resolution/node-cli-command-resolution'
import { getSpawnArgsForWindows } from '../../../shared/shell/launch/windows-batch-spawn'
import { terminateWindowsProcessTree } from '../../pty/process-retirement/windows-process-tree-kill'
import { resolveCodexCommandAsync } from '../../codex-cli/command'
import { readCodexTopLevelString } from '../../codex/configuration/toml/config-toml-top-level-string'
import { resolveStoredAuthMode } from '../credentials/codex-account-identity'

const LOGIN_TIMEOUT_MS = 60_000
const EXIT_WAIT_MS = 3_000
const MAX_OUTPUT_CHARS = 4_000
// The file store is forced: a token in the OS keyring would outlive its account.
const LOGIN_ARGS = ['login', '--with-access-token', '-c', 'cli_auth_credentials_store=file']
const TOKEN_AUTH_MODES = new Set(['personalAccessToken', 'agentIdentity'])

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

/** Has the Codex CLI check the token and save it in `home`. The token travels only over stdin. */
export async function logInWithCodexAccessToken(
  home: string,
  token: string,
  signal: AbortSignal
): Promise<void> {
  assertHomeReadsAuthFile(home)
  const codexCommand = await resolveCodexCommandAsync()
  if (signal.aborted) {
    throw new CodexAccessTokenError('cancelled')
  }
  const { spawnCmd, spawnArgs } = getSpawnArgsForWindows(codexCommand, LOGIN_ARGS)
  const env = withCliRuntimeOnPath(codexCommand, {
    ...process.env,
    CODEX_HOME: home,
    CODEX_ACCESS_TOKEN: undefined
  })
  const child = spawn(spawnCmd, spawnArgs, {
    env,
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true
  })

  const failure = await new Promise<CodexAccessTokenFailure | null>((resolve) => {
    let output = ''
    let stopped: CodexAccessTokenFailure | null = null
    let exitWait: NodeJS.Timeout | undefined
    const collect = (chunk: Buffer): void => {
      output = `${output}${chunk.toString()}`.slice(-MAX_OUTPUT_CHARS)
    }
    const settle = (result: CodexAccessTokenFailure | null): void => {
      clearTimeout(timer)
      clearTimeout(exitWait)
      signal.removeEventListener('abort', onAbort)
      resolve(result)
    }
    // The caller deletes the home next, so a CLI that could still write there exits first.
    const stop = (reason: CodexAccessTokenFailure): void => {
      stopped = reason
      exitWait = setTimeout(() => settle(reason), EXIT_WAIT_MS)
      if (process.platform === 'win32' && child.pid) {
        void terminateWindowsProcessTree(child.pid, { site: 'codex-account-login-teardown' })
      } else {
        child.kill()
      }
    }
    const onAbort = (): void => stop('cancelled')
    const timer = setTimeout(() => stop('unreachable'), LOGIN_TIMEOUT_MS)
    signal.addEventListener('abort', onAbort, { once: true })
    child.stdout.on('data', collect)
    child.stderr.on('data', collect)
    child.on('error', (error: NodeJS.ErrnoException) =>
      settle(error.code === 'ENOENT' ? 'cli-missing' : 'failed')
    )
    child.on('close', (code) =>
      settle(stopped ?? (code === 0 ? null : classifyCodexAccessTokenOutput(output, token)))
    )
    // A CLI that refuses the option exits before it reads.
    child.stdin.on('error', () => {})
    child.stdin.end(`${token}\n`)
  })
  if (failure) {
    throw new CodexAccessTokenError(failure)
  }
}

/** Whether `home` holds a login made from an access token. */
export function holdsCodexAccessToken(home: string): boolean {
  try {
    const mode = resolveStoredAuthMode(JSON.parse(readFileSync(join(home, 'auth.json'), 'utf8')))
    return mode !== null && TOKEN_AUTH_MODES.has(mode)
  } catch {
    return false
  }
}

function assertHomeReadsAuthFile(home: string): void {
  let config = ''
  try {
    config = readFileSync(join(home, 'config.toml'), 'utf8')
  } catch {
    return
  }
  const store = readCodexTopLevelString(config, 'cli_auth_credentials_store')
  if (store && store !== 'file' && store !== 'auto') {
    throw new CodexAccessTokenError('keyring-only')
  }
}
