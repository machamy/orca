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
        'Wait for the response or the running command to finish, then run the shell command.'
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
        "This chat's computer did not run the command. Update Orca there, or ask its owner for access."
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
        if (command === null) {
          return transport.dispatchCommand(text, onSent, options)
        }
        // A chat that takes no message now cannot answer the output either.
        return transport.sendBlockedReason === undefined
          ? dispatchStructuredAgentSessionShellCommand(
              (typed) => runStructuredAgentSessionShellCommand(target, sessionId, typed),
              command,
              failureText,
              onSent
            )
          : Promise.resolve({ handled: true, accepted: false, error: transport.sendBlockedReason })
      }
    }),
    [transport, sessionId, target]
  )
}
