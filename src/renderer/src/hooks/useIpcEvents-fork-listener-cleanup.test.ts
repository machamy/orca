import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  buildStoreState,
  type StoreLike
} from './ipc-events/agent-status/ipc-events-agent-status-store-test-fixtures'
import {
  buildWindowApi,
  stubAuxiliaryModules
} from './ipc-events/agent-status/ipc-events-agent-status-window-test-fixtures'

/** Upstream's own `on*` listeners only need to register and unregister here. */
function withNoopListeners(group: Record<string, unknown>): Record<string, unknown> {
  return new Proxy(group, {
    get: (target, key) =>
      Reflect.get(target, key) ?? (String(key).startsWith('on') ? () => () => {} : undefined)
  })
}

/** Fork contract: fork UI listeners are torn down by the app IPC bridge's own cleanup, exactly once. */
describe('useIpcEvents fork listener cleanup', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.unstubAllGlobals()
  })

  // Loading the bridge's module graph can outlast the default timeout on a busy machine.
  it('unmount tears each fork listener down exactly once', async () => {
    const storeState: StoreLike = buildStoreState({
      setAgentStatus: vi.fn(),
      updateTabTitle: vi.fn(),
      workspaceSessionReady: true,
      updateStatus: { state: 'idle' },
      settings: { terminalFontSize: 13 }
    })
    vi.doMock('../store', () => ({
      useAppStore: {
        subscribe: vi.fn(() => () => {}),
        getState: () => storeState
      }
    }))
    stubAuxiliaryModules()

    const offerUnsub = vi.fn()
    const win = buildWindowApi({ onSet: () => () => {} })
    win.api.ui = withNoopListeners({ ...win.api.ui, onUnityAutoSeedOffer: () => offerUnsub })
    win.api.app = withNoopListeners(win.api.app ?? {})
    win.api.sharedBotHosts = withNoopListeners({ list: async () => ({ hosts: [] }) })
    vi.stubGlobal('window', win)

    const bridge = await import('./ipc-events/app-lifetime-ipc-bridge')
    const { withForkUiIpcListeners } = await import('./fork-ui-ipc-listeners')
    const uninstall = withForkUiIpcListeners(bridge.installAppLifetimeIpcEvents())
    await Promise.resolve()

    expect(offerUnsub).not.toHaveBeenCalled()

    uninstall()
    expect(offerUnsub).toHaveBeenCalledTimes(1)
  }, 180_000)
})
