import type { RefObject } from 'react'
import { useLatestHandler } from '@/lib/use-latest-handler'
import { isNativeChatShellCommandDraft } from '../../../../../../shared/native-chat/native-chat-shell-command'
import type { NativeChatComposerInput } from './native-chat-composer-input'

/** Fork: a `!command` draft turns the message box into a shell prompt. */
export function useNativeChatShellCommandMode(
  enabled: boolean,
  input: {
    draft: string
    textareaRef: RefObject<NativeChatComposerInput | null>
    onDraftChange: (value: string, element: NativeChatComposerInput) => void
    focusComposer: () => void
  }
): { active: boolean; borderClassName: string; exit: (() => void) | undefined } {
  const { draft, textareaRef, onDraftChange, focusComposer } = input
  const active = enabled && isNativeChatShellCommandDraft(draft)
  const exit = useLatestHandler(() => {
    const textarea = textareaRef.current
    if (textarea && isNativeChatShellCommandDraft(draft)) {
      onDraftChange(draft.slice(1), textarea)
    }
    focusComposer()
  })
  return {
    active,
    borderClassName: active ? 'border-chat-warning' : 'border-chat-composer-border',
    exit: active ? exit : undefined
  }
}
