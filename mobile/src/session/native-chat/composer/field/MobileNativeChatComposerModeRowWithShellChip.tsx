import { useContext, type ComponentProps } from 'react'
import { SquareTerminal } from 'lucide-react-native'
import { useForkMobileTranslation } from '../../../../i18n/use-fork-mobile-translation'
import { MobileNativeChatComposerModeChip } from '../commands/MobileNativeChatComposerModeChip'
import { MobileNativeChatShellModeContext } from '../commands/mobile-native-chat-shell-mode-context'
import { MobileNativeChatComposerModeRow as UpstreamModeRow } from './MobileNativeChatComposerModeRow'

/** Upstream's row, with the shell chip beside the goal chip. */
export function MobileNativeChatComposerModeRow({
  goalChip,
  ...props
}: ComponentProps<typeof UpstreamModeRow>): React.JSX.Element {
  const forkT = useForkMobileTranslation()
  const exitShellMode = useContext(MobileNativeChatShellModeContext)
  const chips = exitShellMode ? (
    <>
      {goalChip}
      <MobileNativeChatComposerModeChip
        icon={SquareTerminal}
        label={forkT('chat.shellCommand.chip', 'Shell')}
        exitLabel={forkT(
          'chat.shellCommand.exitMode',
          'Runs in the chat folder. Tap to remove the !'
        )}
        testID="native-chat-shell-chip"
        onExit={exitShellMode}
      />
    </>
  ) : (
    goalChip
  )
  return <UpstreamModeRow {...props} goalChip={chips} />
}
