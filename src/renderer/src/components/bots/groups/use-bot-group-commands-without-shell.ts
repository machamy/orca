import type { Bot } from '../../../../../shared/bot-types'
import type { BotGroup } from '../../../../../shared/bots/groups/bot-group'
import { nativeChatShellCommandOfDraft } from '../../../../../shared/native-chat/native-chat-shell-command'
import { useBotGroupCommands as useUpstreamCommands } from './use-bot-group-commands'

/** A room has no session to run `!cmd` for, so it refuses one in the words it refuses `/cmd` with. */
export function useBotGroupCommands(
  group: BotGroup | undefined,
  bots: readonly Bot[]
): ReturnType<typeof useUpstreamCommands> {
  const commands = useUpstreamCommands(group, bots)
  return {
    ...commands,
    dispatchCommand: (text, ...rest) =>
      commands.dispatchCommand(nativeChatShellCommandOfDraft(text) === null ? text : '/!', ...rest)
  }
}
