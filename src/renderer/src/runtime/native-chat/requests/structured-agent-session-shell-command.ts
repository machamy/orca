import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { AgentSessionShellCommandResult } from '../../../../../shared/rpc-contract/structured-agent-session/structured-agent-session-shell-command-params'
import {
  isNativeChatShellCommandUnsupportedError,
  NATIVE_CHAT_SHELL_COMMAND_CALL_TIMEOUT_MS
} from '../../../../../shared/native-chat/native-chat-shell-command'
import { callRuntimeRpc } from '../../rpc/calls/runtime-rpc-call'

export async function runStructuredAgentSessionShellCommand(
  target: RuntimeClientTarget,
  sessionId: string,
  command: string
): Promise<AgentSessionShellCommandResult | 'unsupported'> {
  try {
    return await callRuntimeRpc<AgentSessionShellCommandResult>(
      target,
      'agentSession.shellCommand',
      { sessionId, command },
      { timeoutMs: NATIVE_CHAT_SHELL_COMMAND_CALL_TIMEOUT_MS }
    )
  } catch (error) {
    if (isNativeChatShellCommandUnsupportedError(error)) {
      return 'unsupported'
    }
    throw error
  }
}
