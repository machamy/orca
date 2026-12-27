// `agentSession.shellCommand` — a person's `!cmd`: the host runs it in the chat folder and records
// the output as an Orca row, then starts a turn on it unless the host's setting is off. Older hosts
// lack the method; clients say so.

import { defineMethod } from '../../../core'
import { typedByOf } from '../../../callers/rpc-caller-typed-by'
import type { GlobalSettings } from '../../../../../../shared/settings/global-settings-types'
import {
  ensureStructuredHostInstalled,
  requireStructuredCapability,
  requireStructuredSessionHost
} from '../creation/structured-agent-session-gate'
import { ShellCommandParams } from '../../../../../../shared/rpc-contract/structured-agent-session/structured-agent-session-shell-command-params'
import { runStructuredAgentSessionShellCommand } from '../../../../../native-chat/agent-session-wire/operations/structured-agent-session-shell-command'
import { STRUCTURED_AGENT_SESSION_THREAD_GOAL_METHODS as UPSTREAM_THREAD_GOAL_METHODS } from './structured-agent-session-thread-goal'

const SHELL_COMMAND_METHODS = [
  defineMethod({
    name: 'agentSession.shellCommand',
    permission: 'workspace',
    // No share link reaches it; a teammate of the workspace may run it, as in its terminals.
    share: 'not-shared',
    callers: { phone: 'execution-host', teammate: { class: 'scoped', hostWindow: 'none' } },
    params: ShellCommandParams,
    handler: async (params, ctx) => {
      requireStructuredCapability(ctx)
      await ensureStructuredHostInstalled(ctx)
      const host = requireStructuredSessionHost(ctx, params.sessionId)
      // The store contract names upstream's settings only; the fork's are in the same object.
      const settings: Partial<
        Pick<GlobalSettings, 'uiLanguage' | 'nativeChatShellCommandStartsTurn'>
      > = ctx.runtime.requireStore().getSettings()
      return runStructuredAgentSessionShellCommand(
        {
          host,
          startsTurn: settings.nativeChatShellCommandStartsTurn !== false,
          typedBy: typedByOf(ctx)
        },
        params.sessionId,
        params.command.trim()
      )
    }
  })
]

/** Upstream's list plus ours, so its registry needs no line for the method. */
export const STRUCTURED_AGENT_SESSION_THREAD_GOAL_METHODS = [
  ...UPSTREAM_THREAD_GOAL_METHODS,
  ...SHELL_COMMAND_METHODS
]
