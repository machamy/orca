import { join } from 'node:path'
import { canCloneWithApfs } from '../ipc/worktrees/linked-paths/worktree-apfs-clone'
import type { UnitySeedResult } from '../../shared/unity-worktree'
import { unityDirectoryHasEntries } from './unity-path-exists'
import { readUnityEditorVersion, seedUnityWorktreeCache } from './unity-project-worktree'

/**
 * Auto-seed after worktree creation (fork feature): a Unity repo's fresh
 * worktree gets its Library from the default checkout without anyone asking.
 *
 * Fire-and-forget by design — creation must not wait multi-seconds on a clone,
 * and a refusal is a normal outcome, not an error: the source editor may be
 * open (the gate that prevents the live-clone incident), the volume may not be
 * APFS, the repo may not be Unity at all. The context menu stays as the manual
 * path for every skipped case.
 */
export async function autoSeedUnityCacheAfterWorktreeCreate(args: {
  sourcePath: string
  worktreePath: string
  /** Fork: per-worktree editor colour (repo setting). */
  tint?: boolean
  /** Sibling worktree folder names, so tints avoid colliding. */
  tintSiblingLabels?: readonly string[]
  /** Manual colour choices (label → hex) from the worktree context menu. */
  tintOverridesByLabel?: Readonly<Record<string, string>>
  /** The repo's stored choice. undefined = never asked — offer instead of act. */
  decision?: boolean
  /** Invoked (at most once) when the choice has not been made yet and seeding
   *  would actually be possible — the renderer turns this into the question. */
  offer?: () => void
  onOutcome?: (outcome: UnitySeedResult | { seeded: false; reason: 'not_a_unity_project' }) => void
}): Promise<void> {
  try {
    if ((await readUnityEditorVersion(args.worktreePath)) === null) {
      args.onOutcome?.({ seeded: false, reason: 'not_a_unity_project' })
      return
    }
    if (args.decision === false) {
      return
    }
    if (args.decision === undefined) {
      // Only ask a question whose "yes" could work: macOS, a seedable source,
      // an unseeded target on the same volume. Anything else would nag about the impossible.
      if (
        process.platform === 'darwin' &&
        (await unityDirectoryHasEntries(join(args.sourcePath, 'Library'))) &&
        !(await unityDirectoryHasEntries(join(args.worktreePath, 'Library'))) &&
        (await canCloneWithApfs(join(args.sourcePath, 'Library'), args.worktreePath))
      ) {
        args.offer?.()
      }
      return
    }
    const result = await seedUnityWorktreeCache({
      worktreePath: args.worktreePath,
      sourcePath: args.sourcePath,
      ...(args.tint === undefined ? {} : { tint: args.tint }),
      ...(args.tintSiblingLabels ? { tintSiblingLabels: args.tintSiblingLabels } : {}),
      ...(args.tintOverridesByLabel ? { tintOverridesByLabel: args.tintOverridesByLabel } : {})
    })
    args.onOutcome?.(result)
  } catch (error) {
    console.warn('[unity] auto-seed after worktree create failed:', error)
  }
}
