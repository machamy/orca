import { describe, expect, it } from 'vitest'
import { getDefaultWorkspaceSession } from '../orca-profiles/constants'
import { withMovedWorktreePaths } from './moved-worktree-session-paths'

describe('withMovedWorktreePaths', () => {
  it.each([
    ['/ws/old', '/ws/new', '/ws/old/src/a.ts', '/ws/new/src/a.ts'],
    ['/ws/old', '/ws/new', '/ws/older/a.ts', '/ws/older/a.ts'],
    ['C:\\ws\\old', 'C:\\ws\\new', 'C:\\ws\\old\\src\\a.ts', 'C:\\ws\\new\\src\\a.ts']
  ])('from %s to %s: %s becomes %s', (oldRoot, newRoot, before, after) => {
    const newId = `repo::${newRoot}`
    const session = { ...getDefaultWorkspaceSession(), activeFileIdByWorktree: { [newId]: before } }
    expect(
      withMovedWorktreePaths(session, `repo::${oldRoot}`, newId).activeFileIdByWorktree
    ).toEqual({ [newId]: after })
  })
})
