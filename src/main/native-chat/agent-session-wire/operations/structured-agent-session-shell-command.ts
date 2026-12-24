import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { isAbsolute, win32 as pathWin32 } from 'node:path'
import { runProcess } from '@orca/process-host'
import type { ProcessSpec } from '@orca/process-host/process-spec'
import { resolveAgentSessionLaunchDirectory } from '../../../runtime/agent-session/launch/agent-session-launch-directory'
import { hostShellEnvironment } from '../../../runtime/agent-session/environment/structured-agent-shell-environment'
import { resolveProfileLoadingShell } from '../../../startup/shell-environment/hydrate-shell-path'
import { parseWslPath } from '../../../wsl/filesystem/unc-path-access'
import { buildWslExecArgs } from '../../../../shared/shell/wsl/wsl-login-shell-command'
import type { StructuredAgentSessionHost } from '../host/structured-agent-session-host'
import { writeStructuredAgentSessionOrcaNote } from '../structured-agent-session-orca-note'
import {
  NATIVE_CHAT_SHELL_COMMAND_TIMEOUT_MS,
  nativeChatShellCommandBody,
  nativeChatShellCommandClientMessageId,
  nativeChatShellCommandRowText,
  type NativeChatShellCommandResult
} from '../../../../shared/native-chat/native-chat-shell-command'
import { structuredAgentSessionMessageSendMutation } from '../../../../shared/agent-session/requests/structured-agent-session-send-mutation'
import { createStructuredAgentSessionOperationId } from '../../../../shared/agent-session/lifecycle/operations/structured-agent-session-mutation'
import type { AgentJournalTypedBy } from '../../../../shared/agent-session/journal/agent-journal-typed-by'
import { stripInheritedAgentSessionEnv } from '../../../../shared/agent-launch/startup/parent-agent-session-env'
import {
  getAppEnvironment,
  hasAppEnvironment
} from '../../../../shared/app-lifecycle/app-environment'
import type { AgentSessionShellCommandResult } from '../../../../shared/rpc-contract/structured-agent-session/structured-agent-session-shell-command-params'

const OUTPUT_CAPTURE_BYTES = 256 * 1024

export type StructuredShellCommandDeps = {
  host: Pick<StructuredAgentSessionHost, 'deps' | 'conversation' | 'send' | 'hasSession'>
  /** Fork: send the typed `!cmd` right after its row, so the agent answers the output now. */
  startsTurn?: boolean
  typedBy?: AgentJournalTypedBy | undefined
  run?: (spec: ProcessSpec) => ReturnType<typeof runProcess>
}

/** Commands that still run, by chat and text. */
const running = new Map<string, AbortController>()
let stopsAtQuit = false

// The time limit is a timer of this process, so a quit has to end what still runs.
function stopRunningAtQuit(): void {
  if (!stopsAtQuit && hasAppEnvironment()) {
    stopsAtQuit = true
    getAppEnvironment().onWillQuit(() => running.forEach((stop) => stop.abort()))
  }
}

type ShellInvocation = Pick<ProcessSpec, 'program' | 'args' | 'cwd'> &
  Partial<Pick<ProcessSpec, 'windowsVerbatimArguments'>>

// The guest login shell supplies the person's PATH; `-l` without `-i` keeps job-control noise out.
const WSL_GUEST_RUN_SCRIPT = [
  's=$(getent passwd "$(id -un)" 2>/dev/null | cut -d: -f7)',
  '[ -x "$s" ] || s=/bin/sh',
  'cd "$1" || exit 1',
  'exec "$s" -lc "$2"'
].join('\n')

// Windows consoles default to the OEM code page (CP949 on Korean Windows); output is read as UTF-8.
const CMD_UTF8 = 'chcp 65001 > nul'
const POWERSHELL_UTF8 =
  '[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); $OutputEncoding = [Console]::OutputEncoding; '
const GIT_BASH_UTF8 = 'chcp.com 65001 >/dev/null 2>&1; '

// wsl.exe and a cmd entering a UNC folder need a Windows directory that outlives any worktree.
function windowsNeutralCwd(): string {
  return process.env.SystemRoot || homedir()
}

function shellInvocation(command: string, cwd: string): ShellInvocation {
  const shell = resolveProfileLoadingShell()
  if (process.platform !== 'win32') {
    return { program: shell ?? '/bin/sh', args: ['-c', command], cwd }
  }
  // A WSL folder runs in its distro, where the agent of that folder runs too.
  const wsl = parseWslPath(cwd)
  if (wsl) {
    return {
      program: 'wsl.exe',
      args: buildWslExecArgs(wsl.distro, [
        'sh',
        '-c',
        WSL_GUEST_RUN_SCRIPT,
        'sh',
        wsl.linuxPath,
        command
      ]),
      cwd: windowsNeutralCwd()
    }
  }
  if (!shell) {
    // cmd cannot start in a UNC folder; pushd maps it to a drive letter first.
    const unc = cwd.startsWith('\\\\')
    const enter = unc ? ` & (pushd "${cwd}" || exit /b 1)` : ''
    return {
      program: process.env.ComSpec || 'cmd.exe',
      args: ['/d', '/s', '/c', `"${CMD_UTF8}${enter} & ${command}"`],
      cwd: unc ? windowsNeutralCwd() : cwd,
      windowsVerbatimArguments: true
    }
  }
  const name = pathWin32.basename(shell).toLowerCase()
  return name === 'powershell.exe' || name === 'pwsh.exe'
    ? {
        program: shell,
        args: ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', POWERSHELL_UTF8 + command],
        cwd
      }
    : { program: shell, args: ['-c', GIT_BASH_UTF8 + command], cwd }
}

async function chatFolder(
  { store, resolveWorkspacePath }: StructuredShellCommandDeps['host']['deps'],
  record: NonNullable<ReturnType<StructuredShellCommandDeps['host']['deps']['store']['getRecord']>>
): Promise<string | null> {
  try {
    const folder = resolveWorkspacePath
      ? await resolveAgentSessionLaunchDirectory({ store, resolveWorkspacePath }, record)
      : record.launchDirectory
    return folder && isAbsolute(folder) ? folder : null
  } catch {
    return null
  }
}

async function runInChatFolder(
  run: NonNullable<StructuredShellCommandDeps['run']>,
  command: string,
  cwd: string,
  signal: AbortSignal
): ReturnType<typeof runProcess> {
  // No terminal answers a prompt, so git must fail instead of waiting for one.
  const env = { ...(await hostShellEnvironment()), GIT_TERMINAL_PROMPT: '0' }
  stripInheritedAgentSessionEnv(env)
  return run({
    ...shellInvocation(command, cwd),
    env,
    timeoutMs: NATIVE_CHAT_SHELL_COMMAND_TIMEOUT_MS,
    maxOutputBytes: OUTPUT_CAPTURE_BYTES,
    // The deadline stops what the shell started too, not only the shell.
    terminationBarrier: true,
    signal
  })
}

/** Runs a person's `!cmd` beside the agent and records it as an Orca row the next message carries. */
export async function runStructuredAgentSessionShellCommand(
  deps: StructuredShellCommandDeps,
  sessionId: string,
  command: string
): Promise<AgentSessionShellCommandResult> {
  const record = deps.host.deps.store.getRecord(sessionId)
  if (!record) {
    return { ok: false, reason: 'not-open' }
  }
  const { journal } = await deps.host.conversation(sessionId)
  const [turn, pending] = await Promise.all([
    journal.reads.newestTurn(),
    journal.reads.pendingSubmissions()
  ])
  if (turn?.state === 'running' || pending.length > 0) {
    return { ok: false, reason: 'working' }
  }
  const cwd = await chatFolder(deps.host.deps, record)
  if (!cwd) {
    return { ok: false, reason: 'folder-unavailable' }
  }
  // Nothing shows that a command runs, so a person may well send it again.
  const key = `${sessionId}\n${command}`
  if (running.has(key)) {
    return { ok: false, reason: 'working' }
  }
  const stop = new AbortController()
  running.set(key, stop)
  stopRunningAtQuit()
  const outcome = await runInChatFolder(deps.run ?? runProcess, command, cwd, stop.signal).finally(
    () => running.delete(key)
  )
  const result: NativeChatShellCommandResult = {
    command,
    stdout: outcome.stdout,
    stderr: outcome.stderr,
    exitCode: outcome.code,
    signal: outcome.signal,
    timedOut: outcome.timedOut,
    truncated: outcome.outputTruncated === true
  }
  // Asked before the row is written, which opens a closed chat again.
  const stillOpen = deps.host.hasSession(sessionId)
  const runId = randomUUID()
  await writeStructuredAgentSessionOrcaNote(
    deps.host,
    sessionId,
    nativeChatShellCommandClientMessageId(runId),
    nativeChatShellCommandBody({ runId, text: nativeChatShellCommandRowText(result) })
  )
  if (deps.startsTurn && stillOpen && !stop.signal.aborted) {
    // A cold agent may take longer to admit the turn than the client waits for this reply.
    void sendShellCommandTurn(deps, sessionId, command)
  }
  return { ok: true }
}

/** The row rides along with this send; a refused send leaves it for the person's next message. */
async function sendShellCommandTurn(
  { host, typedBy }: StructuredShellCommandDeps,
  sessionId: string,
  command: string
): Promise<void> {
  const record = host.deps.store.getRecord(sessionId)
  if (!record) {
    return
  }
  try {
    const result = await host.send(
      { callerKey: 'trusted-local:shell-command-turn' },
      {
        ...structuredAgentSessionMessageSendMutation({
          sessionId,
          clientOperationId: createStructuredAgentSessionOperationId(randomUUID),
          expectedRuntimeFence: record.lease.runtimeFence,
          // The person may have sent something else while the command ran.
          delivery: 'queue-if-active',
          body: {
            kind: 'message',
            role: 'user',
            blocks: [{ type: 'text', text: `!${command}` }],
            ...(typedBy ? { typedBy } : {})
          }
        }),
        // The person's words: only those carry unread `!cmd` rows to the agent.
        personsMessage: true
      }
    )
    if (!result.ok) {
      host.deps.logger.warn('shell command turn was refused', {
        scope: 'shell-command',
        sessionId,
        refusal: result.refusal
      })
    }
  } catch (error) {
    host.deps.logger.warn('shell command turn failed', { scope: 'shell-command', sessionId, error })
  }
}
