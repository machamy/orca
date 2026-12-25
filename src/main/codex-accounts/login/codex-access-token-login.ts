import { runProcess } from '@orca/process-host'
import type { ProcessResult, ProcessSpec } from '@orca/process-host/process-spec'
import { withCliRuntimeOnPathAsync } from '../../../shared/shell/command-resolution/node-cli-command-async-resolution'
import {
  classifyCodexAccessTokenFailure,
  codexAccessTokenErrorMessage
} from '../../../shared/agent-accounts/codex/codex-access-token-errors'
import { resolveCodexCommandAsync } from '../../codex-cli/command'

const LOGIN_TIMEOUT_MS = 60_000
const MAX_OUTPUT_BYTES = 16_384
const MAX_DETAIL_CHARS = 300
const JWT_LIKE_RE = /eyJ[\w-]+\.[\w-]+\.[\w-]*/g
const ANSI_ESCAPE_RE = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*[a-zA-Z]`, 'g')

export type CodexAccessTokenLoginDependencies = {
  resolveCommand?: () => Promise<string>
  run?: (spec: ProcessSpec) => Promise<ProcessResult>
  timeoutMs?: number
}

/** Fork: signs `codexHome` in with the official `codex login --with-access-token`, passing the token on stdin only. */
export async function runCodexAccessTokenLogin(
  codexHome: string,
  accessToken: string,
  dependencies: CodexAccessTokenLoginDependencies = {}
): Promise<void> {
  const command = await (dependencies.resolveCommand ?? resolveCodexCommandAsync)()
  const env = await withCliRuntimeOnPathAsync(command, { ...process.env, CODEX_HOME: codexHome })
  let result: ProcessResult
  try {
    result = await (dependencies.run ?? runProcess)({
      program: command,
      args: ['login', '--with-access-token'],
      env,
      input: accessToken,
      timeoutMs: dependencies.timeoutMs ?? LOGIN_TIMEOUT_MS,
      maxOutputBytes: MAX_OUTPUT_BYTES
    })
  } catch (error) {
    const missing = error instanceof Error && 'code' in error && error.code === 'ENOENT'
    throw new Error(codexAccessTokenErrorMessage(missing ? 'cli-missing' : 'failed'))
  }
  if (result.timedOut) {
    throw new Error(codexAccessTokenErrorMessage('timeout'))
  }
  if (result.code === 0) {
    return
  }
  const cleaned = `${result.stdout}\n${result.stderr}`
    .replace(ANSI_ESCAPE_RE, '')
    .split(accessToken)
    .join('[redacted]')
    .replace(JWT_LIKE_RE, '[redacted]')
  const failure = classifyCodexAccessTokenFailure(cleaned)
  throw new Error(
    codexAccessTokenErrorMessage(failure, failure === 'failed' ? lastLine(cleaned) : undefined)
  )
}

function lastLine(text: string): string {
  const line = text
    .split(/\r?\n/)
    .map((entry) => entry.trim())
    .findLast(Boolean)
  return (line ?? '').slice(0, MAX_DETAIL_CHARS)
}
