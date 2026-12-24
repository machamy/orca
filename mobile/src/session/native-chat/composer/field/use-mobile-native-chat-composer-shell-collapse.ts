import { useContext } from 'react'
import { useMobileColors } from '../../../../theme/use-mobile-color-scheme'
import { MobileNativeChatShellModeContext } from '../commands/mobile-native-chat-shell-mode-context'
import { useMobileNativeChatComposerCollapse as useUpstreamCollapse } from './use-mobile-native-chat-composer-collapse'

/** Upstream's box frame, with a warning border while the draft is a shell command. */
export function useMobileNativeChatComposerCollapse(collapsed: boolean) {
  const collapse = useUpstreamCollapse(collapsed)
  const colors = useMobileColors()
  const shellMode = useContext(MobileNativeChatShellModeContext) !== null
  return shellMode
    ? { ...collapse, frame: { ...collapse.frame, borderColor: colors.statusAmber } }
    : collapse
}
