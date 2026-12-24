import { SquareTerminal } from 'lucide-react'
import { useForkTranslate } from '@/i18n/use-fork-translate'
import { NativeChatComposerModeChip } from './NativeChatComposerModeChip'

export function NativeChatComposerShellChip(props: { onExit: () => void }): React.JSX.Element {
  const forkT = useForkTranslate()
  return (
    <NativeChatComposerModeChip
      icon={SquareTerminal}
      label={forkT('components.native-chat.shellCommand.chip', 'Shell')}
      exitLabel={forkT(
        'components.native-chat.shellCommand.exitMode',
        'Runs in the chat folder. Click to remove the !'
      )}
      onExit={props.onExit}
    />
  )
}
