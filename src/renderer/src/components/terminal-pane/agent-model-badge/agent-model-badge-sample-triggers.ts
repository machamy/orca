import type { ManagedPane } from '@/lib/pane-manager/pane-manager-types'
import { subscribeAppStoreKeys } from '@/store/use-app-store-keys'
import { subscribeAgentModelBadgeStatusLine } from './agent-model-badge-statusline-feed'

const SIGNAL_SAMPLE_DELAY_MS = 100
// Screen reads cost a serialize per Claude pane, so a busy pane is read at most this often.
const SCREEN_SAMPLE_DELAY_MS = 3000

/** Resamples on each source's own change signal and stays quiet while nothing changes. */
export function installAgentModelBadgeSampleTriggers(args: {
  screenPanes: readonly ManagedPane[]
  sample: () => void
}): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null
  let dueAt = 0
  const request = (delayMs: number): void => {
    const nextDueAt = Date.now() + delayMs
    if (timer !== null) {
      if (dueAt <= nextDueAt) {
        return
      }
      clearTimeout(timer)
    }
    dueAt = nextDueAt
    timer = setTimeout(() => {
      timer = null
      args.sample()
    }, delayMs)
  }
  const onSignal = (): void => request(SIGNAL_SAMPLE_DELAY_MS)
  const onScreen = (): void => request(SCREEN_SAMPLE_DELAY_MS)
  const disposers = [
    subscribeAgentModelBadgeStatusLine(onSignal),
    subscribeAppStoreKeys(['agentStatusByPaneKey', 'settings'], onSignal),
    ...args.screenPanes.flatMap((pane) => {
      const write = pane.terminal.onWriteParsed(onScreen)
      const resize = pane.terminal.onResize(onScreen)
      return [() => write.dispose(), () => resize.dispose()]
    })
  ]
  return () => {
    for (const dispose of disposers) {
      dispose()
    }
    if (timer !== null) {
      clearTimeout(timer)
    }
  }
}
