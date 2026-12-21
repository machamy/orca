import type { ClaudeStatusLineModelReport } from '../../../../../shared/claude-statusline-model-badge'

// Fork: latest statusline model/effort per pane (see claude-statusline-model-badge.ts).
// Module-level because each badge reads it when it resamples; a store slice would re-render
// the app on each statusline change for a value only the badge reads.
const reportsByPaneKey = new Map<string, ClaudeStatusLineModelReport>()
const listeners = new Set<() => void>()
let unsubscribe: (() => void) | null = null

function notifyListeners(): void {
  for (const listener of listeners) {
    listener()
  }
}

export function subscribeAgentModelBadgeStatusLine(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Starts listening once per renderer; a no-op where the bridge is absent (web client). */
export function ensureAgentModelBadgeStatusLineFeed(): void {
  if (unsubscribe || typeof window === 'undefined') {
    return
  }
  const bridge = window.api?.agentModelBadge
  if (!bridge?.onStatusLine) {
    return
  }
  unsubscribe = bridge.onStatusLine((report) => {
    reportsByPaneKey.set(report.paneKey, report)
    notifyListeners()
  })
  // Why: reports that arrived before this subscription only exist in main now.
  void bridge
    .snapshot?.()
    .then((reports) => {
      for (const report of reports) {
        if (!reportsByPaneKey.has(report.paneKey)) {
          reportsByPaneKey.set(report.paneKey, report)
        }
      }
      notifyListeners()
    })
    .catch(() => {})
}

export function readAgentModelBadgeStatusLine(
  paneKey: string
): ClaudeStatusLineModelReport | undefined {
  return reportsByPaneKey.get(paneKey)
}

export function recordAgentModelBadgeStatusLineForTests(
  report: ClaudeStatusLineModelReport | null
): void {
  if (report) {
    reportsByPaneKey.set(report.paneKey, report)
  } else {
    reportsByPaneKey.clear()
  }
}
