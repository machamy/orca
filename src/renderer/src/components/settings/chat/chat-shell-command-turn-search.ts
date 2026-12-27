import { forkTranslate } from '@/i18n/fork-translate'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import type { SettingsSearchEntry } from '../search/settings-search'
import { searchKeywords } from '../search/settings-search-keywords'

export const getChatShellCommandTurnSearchEntry = createLocalizedCatalog(
  (): SettingsSearchEntry => ({
    targetSectionId: 'chat-shell-command-turn',
    title: forkTranslate(
      'components.settings.nativeChat.shellCommandTurnTitle',
      'Agent answers ! commands'
    ),
    description: forkTranslate(
      'components.settings.nativeChat.shellCommandTurnCopy',
      'After a !command runs, the agent reads its output and replies right away. Off, the output goes along with your next message. Applies to chats that run on this computer.'
    ),
    keywords: searchKeywords([
      ['auto.components.settings.TerminalPane.a909136b3f', 'shell'],
      ['auto.components.settings.TerminalPane.17ad899ba4', 'bash'],
      '!',
      ['auto.components.settings.general.search.dbeb1f348e', 'command'],
      ['auto.components.settings.TerminalPane.81694f1584', 'terminal']
    ])
  })
)
