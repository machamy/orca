import { useCallback, type ComponentProps } from 'react'
import { isNativeChatShellCommandDraft } from '../../../../../src/shared/native-chat/native-chat-shell-command'
import { MobileNativeChatShellModeContext } from './commands/mobile-native-chat-shell-mode-context'
import { MobileNativeChatComposer as UpstreamComposer } from './MobileNativeChatComposer'

/** Desktop's shell mode: a structured chat runs a `!` draft on its host, and the box says so. */
export function MobileNativeChatComposer(
  props: ComponentProps<typeof UpstreamComposer>
): React.JSX.Element {
  const { editSession, onChangeText, structured, value } = props
  const active = Boolean(structured) && !editSession && isNativeChatShellCommandDraft(value)
  const exit = useCallback(() => onChangeText(value.slice(1)), [onChangeText, value])
  return (
    <MobileNativeChatShellModeContext.Provider value={active ? exit : null}>
      <UpstreamComposer {...props} />
    </MobileNativeChatShellModeContext.Provider>
  )
}
