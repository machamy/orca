import { nativeChatShellCommandOfDraft } from '../../../../shared/native-chat/native-chat-shell-command'
import { useBotGroupCommands as useUpstreamCommands } from './use-bot-group-commands'

/** A room has no folder to run `!cmd` in, so it refuses one in the words it refuses `/cmd` with. */
export function useBotGroupCommands(
  ...args: Parameters<typeof useUpstreamCommands>
): ReturnType<typeof useUpstreamCommands> {
  const commands = useUpstreamCommands(...args)
  return {
    ...commands,
    dispatchCommand: (text, ...rest) =>
      commands.dispatchCommand(nativeChatShellCommandOfDraft(text) === null ? text : '/!', ...rest)
  }
}
