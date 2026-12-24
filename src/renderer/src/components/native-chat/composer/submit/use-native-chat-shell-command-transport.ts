import { useMemo } from 'react'
import {
  dispatchStructuredAgentSessionShellCommand,
  type ShellCommandFailure
} from '../../../../../../shared/agent-session/view/structured-agent-session-shell-command-dispatch'
import { nativeChatShellCommandOfDraft } from '../../../../../../shared/native-chat/native-chat-shell-command'
import { forkTranslate } from '@/i18n/fork-translate'
import { runStructuredAgentSessionShellCommand } from '@/runtime/native-chat/requests/structured-agent-session-shell-command'
import type { NativeChatStructuredComposerTransport } from './native-chat-structured-composer-transport'
import { useNativeChatStructuredComposerTransport as useUpstreamTransport } from './use-native-chat-structured-composer-transport'

function failureText(failure: ShellCommandFailure): string {
  switch (failure) {
    case 'working':
      return forkTranslate(
        'components.native-chat.composerErrors.shellCommandWorking',
        'Wait for the response to finish, then run the shell command.'
      )
    case 'not-open':
      return forkTranslate(
        'components.native-chat.composerErrors.shellCommandNotOpen',
        'Open this chat again, then run the shell command.'
      )
    case 'folder-unavailable':
      return forkTranslate(
        'components.native-chat.composerErrors.shellCommandFolderUnavailable',
        "This chat's folder is unavailable, so the shell command did not run."
      )
    case 'unsupported':
      return forkTranslate(
        'components.native-chat.composerErrors.shellCommandUnsupportedByHost',
        'This chat host cannot run ! shell commands. Update Orca on that host.'
      )
    case 'failed':
      return forkTranslate(
        'components.native-chat.composerErrors.shellCommandFailed',
        'No result came back. The command may have run, so check the chat before running it again.'
      )
  }
}

/** Upstream's transport, except that `!cmd` runs on the chat host. */
export function useNativeChatStructuredComposerTransport(
  args: Parameters<typeof useUpstreamTransport>[0]
): NativeChatStructuredComposerTransport {
  const transport = useUpstreamTransport(args)
  const { sessionId, target } = args.props
  return useMemo<NativeChatStructuredComposerTransport>(
    () => ({
      ...transport,
      dispatchCommand: (text, onSent, options) => {
        const command = nativeChatShellCommandOfDraft(text)
        return command === null
          ? transport.dispatchCommand(text, onSent, options)
          : dispatchStructuredAgentSessionShellCommand(
              (typed) => runStructuredAgentSessionShellCommand(target, sessionId, typed),
              command,
              failureText,
              onSent
            )
      }
    }),
    [transport, sessionId, target]
  )
}
