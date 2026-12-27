import { cn } from '@/lib/class-names'
import { useLatestHandler } from '@/lib/use-latest-handler'
import { isNativeChatShellCommandDraft } from '../../../../../../shared/native-chat/native-chat-shell-command'
import type { NativeChatComposerFieldProps } from '../../native-chat-composer-field-props'
import { structuredAgentSessionIdOfDraftScope } from '@/store/native-chat/drafts/native-chat-draft-scope'
import { NativeChatShellModeContext } from '../native-chat-shell-mode-context'
import { NativeChatComposerField as UpstreamField } from './NativeChatComposerField'
import '../native-chat-shell-mode.css'

/** A structured chat runs a `!` draft on its host, so its message box turns into a shell prompt. */
export function NativeChatComposerField(props: NativeChatComposerFieldProps): React.JSX.Element {
  const { draft, textareaRef, onDraftChange } = props
  const active =
    structuredAgentSessionIdOfDraftScope(props.draftScopeKey) !== null &&
    !props.editSession &&
    isNativeChatShellCommandDraft(draft)
  const exit = useLatestHandler(() => {
    const textarea = textareaRef.current
    if (textarea && isNativeChatShellCommandDraft(draft)) {
      onDraftChange(draft.slice(1), textarea)
    }
    textareaRef.current?.focus()
  })
  return (
    <NativeChatShellModeContext.Provider value={active ? exit : null}>
      <div className={cn('contents', active && 'native-chat-shell-mode')}>
        <UpstreamField {...props} />
      </div>
    </NativeChatShellModeContext.Provider>
  )
}
