import React from 'react'
import { UnityWorktreeMenuProvider } from '../../unity-worktree-menu-items'
import { WorktreeContextMenuPopup as UpstreamWorktreeContextMenuPopup } from './WorktreeContextMenuPopup'

export function WorktreeContextMenuPopup(
  props: React.ComponentProps<typeof UpstreamWorktreeContextMenuPopup>
): React.JSX.Element {
  return (
    <UnityWorktreeMenuProvider model={props.model}>
      <UpstreamWorktreeContextMenuPopup {...props} />
    </UnityWorktreeMenuProvider>
  )
}
