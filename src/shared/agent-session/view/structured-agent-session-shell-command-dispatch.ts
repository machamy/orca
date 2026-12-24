import type {
  AgentSessionShellCommandRefusal,
  AgentSessionShellCommandResult
} from '../../rpc-contract/structured-agent-session/structured-agent-session-shell-command-params'
import type { StructuredAgentSessionCommandOutcome } from './structured-agent-session-composer'

export type ShellCommandFailure = AgentSessionShellCommandRefusal | 'unsupported' | 'failed'

const FAILURE_COPY: Record<ShellCommandFailure, string> = {
  working: 'Wait for the response or the running command to finish, then run the shell command.',
  'not-open': 'Open this chat again, then run the shell command.',
  'folder-unavailable': "This chat's folder is unavailable, so the shell command did not run.",
  unsupported:
    "This chat's computer did not run the command. Update Orca there, or ask its owner for access.",
  failed:
    'No result came back. The command may have run, so check the chat before running it again.'
}

export function shellCommandFailureText(failure: ShellCommandFailure): string {
  return FAILURE_COPY[failure]
}

type ShellCommandRunner = (
  command: string
) => Promise<AgentSessionShellCommandResult | 'unsupported'>

/** `!cmd` as a composer command: a refusal comes back in the composer's own words. */
export async function dispatchStructuredAgentSessionShellCommand(
  run: ShellCommandRunner,
  command: string,
  say: (failure: ShellCommandFailure) => string,
  onSent?: () => void
): Promise<StructuredAgentSessionCommandOutcome> {
  const refused = (failure: ShellCommandFailure) => ({
    handled: true,
    accepted: false,
    error: say(failure)
  })
  let result: Awaited<ReturnType<ShellCommandRunner>>
  try {
    const running = run(command)
    // The command may run for minutes; the draft leaves now and comes back on a refusal.
    onSent?.()
    result = await running
  } catch {
    return refused('failed')
  }
  if (result === 'unsupported') {
    return refused('unsupported')
  }
  return result.ok ? { handled: true, accepted: true, error: null } : refused(result.reason)
}
