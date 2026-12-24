import type { AgentSessionShellCommandResult } from '../../../../../../src/shared/rpc-contract/structured-agent-session/structured-agent-session-shell-command-params'
import {
  isNativeChatShellCommandUnsupportedError,
  nativeChatShellCommandOfDraft,
  NATIVE_CHAT_SHELL_COMMAND_CALL_TIMEOUT_MS
} from '../../../../../../src/shared/native-chat/native-chat-shell-command'
import {
  dispatchStructuredAgentSessionShellCommand,
  shellCommandFailureText
} from '../../../../../../src/shared/agent-session/view/structured-agent-session-shell-command-dispatch'
import { translate } from '../../../../i18n/mobile-i18n'
import { callAgentSession } from '../../agent-session/mobile-structured-agent-session-rpc'
import type { MobileNativeChatSendOutcome } from '../delivery/mobile-native-chat-send'
import { dispatchMobileStructuredCommand as dispatchUpstreamCommand } from './mobile-structured-composer-command'

export {
  mobileStructuredCommandHolds,
  mobileStructuredCommandWaitsInLine
} from './mobile-structured-composer-command'

type CommandInput = Parameters<typeof dispatchUpstreamCommand>[0]

async function runShellCommand(
  input: CommandInput,
  command: string
): Promise<AgentSessionShellCommandResult | 'unsupported'> {
  try {
    return await callAgentSession<AgentSessionShellCommandResult>(
      input.client,
      'agentSession.shellCommand',
      { sessionId: input.sessionId, command },
      NATIVE_CHAT_SHELL_COMMAND_CALL_TIMEOUT_MS
    )
  } catch (error) {
    if (isNativeChatShellCommandUnsupportedError(error)) {
      return 'unsupported'
    }
    throw error
  }
}

/** Runs `!cmd` on the chat's computer; every other command is upstream's. */
export async function dispatchMobileStructuredCommand(
  input: CommandInput
): Promise<MobileNativeChatSendOutcome | null> {
  const command = nativeChatShellCommandOfDraft(input.text)
  if (command === null) {
    return dispatchUpstreamCommand(input)
  }
  if (input.hasAttachments) {
    input.onError(
      translate(
        'session.structuredComposerCommand.removeAttachments',
        'Remove attachments before using a chat-session command.'
      )
    )
    return 'rejected'
  }
  const outcome = await dispatchStructuredAgentSessionShellCommand(
    (typed) => runShellCommand(input, typed),
    command,
    shellCommandFailureText
  )
  if (outcome.error) {
    input.onError(outcome.error)
  }
  return outcome.accepted ? 'accepted' : 'rejected'
}
