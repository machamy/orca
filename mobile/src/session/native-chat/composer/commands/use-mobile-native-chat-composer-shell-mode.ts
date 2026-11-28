import { createElement, Fragment, type ReactNode } from 'react'
import { SquareTerminal } from 'lucide-react-native'
import { isNativeChatShellCommandDraft } from '../../../../../../src/shared/native-chat/native-chat-shell-command'
import { useMobileTranslation } from '../../../../i18n/use-mobile-translation'
import { useMobileColors } from '../../../../theme/use-mobile-color-scheme'
import { MobileNativeChatComposerModeChip } from './MobileNativeChatComposerModeChip'

/** Fork: desktop's shell mode — a structured chat runs a `!` draft on its host, so the composer says so. */
export function useMobileNativeChatComposerShellMode(
  structured: unknown,
  editSession: unknown,
  value: string,
  onChangeText: (text: string) => void
): {
  bar: <T extends unknown[]>(...styles: T) => [...T, { borderColor: string } | undefined]
  besideGoal: (goalChip: ReactNode) => ReactNode
} {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  if (structured === null || Boolean(editSession) || !isNativeChatShellCommandDraft(value)) {
    return { bar: (...styles) => [...styles, undefined], besideGoal: (goalChip) => goalChip }
  }
  const chip = createElement(MobileNativeChatComposerModeChip, {
    icon: SquareTerminal,
    label: t('chat.shellCommand.chip', 'Shell'),
    exitLabel: t('chat.shellCommand.exitMode', 'Runs in the chat folder. Tap to remove the !'),
    testID: 'native-chat-shell-chip',
    onExit: () => onChangeText(value.slice(1))
  })
  return {
    bar: (...styles) => [...styles, { borderColor: colors.statusAmber }],
    besideGoal: (goalChip) => createElement(Fragment, null, goalChip, chip)
  }
}
