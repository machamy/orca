import React, { createContext, useContext } from 'react'
import { useWorktreesForRepo } from '@/store/slices/worktrees/listing/use-worktree-catalog'
import type { WorktreeContextMenuModel } from './workspace-actions/context-menu/use-worktree-context-menu-model'
import { useUnityWorktreeMenu } from './worktree-unity-menu'

const UnityMenuItemsContext = createContext<React.ReactNode>(null)

/** Holds the Unity menu's state and dialogs around the popup, so both outlive the menu that opened them. */
export function UnityWorktreeMenuProvider({
  model,
  children
}: {
  model: Pick<WorktreeContextMenuModel, 'worktree' | 'repo' | 'menuOpen' | 'isDeleting'>
  children: React.ReactNode
}): React.JSX.Element {
  const { worktree, repo, menuOpen, isDeleting } = model
  const allWorktrees = useWorktreesForRepo(menuOpen ? worktree.repoId : null)
  const { menuItems, confirmDialog } = useUnityWorktreeMenu({
    worktree,
    repo,
    menuOpen,
    isDeleting,
    allWorktrees
  })
  return (
    <>
      <UnityMenuItemsContext.Provider value={menuItems}>{children}</UnityMenuItemsContext.Provider>
      {confirmDialog}
    </>
  )
}

export function UnityWorktreeMenuItems(): React.ReactNode {
  return useContext(UnityMenuItemsContext)
}
