import type { WebContents } from 'electron'
import { CODEX_SIGN_IN_SAVING_CHANNEL } from '#shared/agent-accounts/codex/codex-device-code'

type Sender = Pick<WebContents, 'id' | 'once' | 'off' | 'send'>

/** Fork: Codex sign-ins a window runs by id. It cancels only its own, and they stop when its page goes away. */
export function windowOwnedRequests(): {
  run: <T>(
    sender: Sender,
    requestId: string,
    handle: (signal: AbortSignal, onSaving: () => void) => Promise<T>
  ) => Promise<T>
  cancel: (sender: Sender, requestId: string) => void
} {
  const running = new Map<string, AbortController>()
  const keyOf = (sender: Sender, requestId: string): string => `${sender.id}:${requestId}`
  return {
    run: async (sender, requestId, handle) => {
      const key = keyOf(sender, requestId)
      const cancel = new AbortController()
      const stop = (): void => cancel.abort()
      running.set(key, cancel)
      // Whatever ends the page that asked: closing its window, a reload, or a crash.
      sender.once('destroyed', stop)
      sender.once('did-navigate', stop)
      sender.once('render-process-gone', stop)
      try {
        return await handle(cancel.signal, () => {
          if (!cancel.signal.aborted) {
            sender.send(CODEX_SIGN_IN_SAVING_CHANNEL, requestId)
          }
        })
      } finally {
        running.delete(key)
        sender.off('destroyed', stop)
        sender.off('did-navigate', stop)
        sender.off('render-process-gone', stop)
      }
    },
    cancel: (sender, requestId) => running.get(keyOf(sender, requestId))?.abort()
  }
}
