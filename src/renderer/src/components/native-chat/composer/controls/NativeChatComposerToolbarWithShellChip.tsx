import { useContext } from 'react'
import { NativeChatShellModeContext } from '../native-chat-shell-mode-context'
import { NativeChatComposerShellChip } from './NativeChatComposerShellChip'
import { NativeChatComposerToolbar as UpstreamToolbar } from './NativeChatComposerToolbar'

export type { NativeChatComposerControl } from './NativeChatComposerToolbar'

/** Adds the chip that says a `!` draft will run on the chat host, last on the left. */
export function NativeChatComposerToolbar({
  left,
  ...props
}: React.ComponentProps<typeof UpstreamToolbar>): React.JSX.Element {
  const exitShellMode = useContext(NativeChatShellModeContext)
  const controls = exitShellMode
    ? [
        ...left,
        {
          id: 'shell',
          priority: 4,
          content: <NativeChatComposerShellChip onExit={exitShellMode} />,
          overflow: (close: () => void) => (
            <NativeChatComposerShellChip
              onExit={() => {
                exitShellMode()
                close()
              }}
            />
          )
        }
      ]
    : left
  return <UpstreamToolbar {...props} left={controls} />
}
