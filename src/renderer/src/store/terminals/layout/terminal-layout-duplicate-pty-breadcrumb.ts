import { recordRendererCrashBreadcrumb } from '@/diagnostics/crash-reporting/crash-breadcrumb-recorder'
import { transferNormalizedTerminalLayoutPtyOwnership as transferUpstream } from '../hydration/workspace-terminal-hydration-patch'

/** Traced because a duplicate PTY shrinks a split without a teardown breadcrumb of its own. */
export function transferNormalizedTerminalLayoutPtyOwnership(
  ...[state, tabId, transfers]: Parameters<typeof transferUpstream>
): void {
  if (transfers.length > 0) {
    recordRendererCrashBreadcrumb('leaf_prune_dup_pty', { tab: tabId.slice(0, 8) })
  }
  transferUpstream(state, tabId, transfers)
}
