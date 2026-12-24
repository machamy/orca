import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const toastFn = vi.fn()
const toastSuccess = vi.fn()
const toastError = vi.fn()
vi.mock('sonner', () => ({
  toast: Object.assign((...args: unknown[]) => toastFn(...args), {
    success: (...args: unknown[]) => toastSuccess(...args),
    error: (...args: unknown[]) => toastError(...args)
  })
}))
vi.mock('@/i18n/i18n', () => ({
  getIntlLocale: () => 'en',
  translate: (_key: string, fallback: string, values?: Record<string, unknown>) =>
    values
      ? fallback.replace(/\{\{(\w+)\}\}/g, (_m, name: string) => String(values[name] ?? ''))
      : fallback
}))
const updateRepo = vi.fn()
let storeState: {
  updateRepo: typeof updateRepo
  repos: { id: string; path: string; executionHostId?: string }[]
}
vi.mock('@/store', () => ({
  useAppStore: { getState: () => storeState }
}))
vi.mock('@/store/actions', () => ({
  appStoreActions: { updateRepo: (...args: unknown[]) => updateRepo(...args) }
}))

import { installUnityAutoSeedOffer } from './unity-auto-seed-offer'

type OfferPayload = { repoId: string; worktreePath: string }

const offerListener: { current: ((payload: OfferPayload) => void) | null } = { current: null }
const offerUnsub = vi.fn()
const seedWorktreeCache = vi.fn()

async function flush(): Promise<void> {
  for (let turn = 0; turn < 4; turn++) {
    await Promise.resolve()
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  offerListener.current = null
  updateRepo.mockResolvedValue(true)
  seedWorktreeCache.mockResolvedValue({ seeded: true })
  storeState = {
    updateRepo,
    repos: [
      { id: 'r1', path: '/other-computer', executionHostId: 'runtime:server' },
      { id: 'r1', path: '/repo' }
    ]
  }
  vi.stubGlobal('window', {
    api: {
      unity: {
        seedWorktreeCache,
        onAutoSeedOffer: (listener: (payload: OfferPayload) => void) => {
          offerListener.current = listener
          return offerUnsub
        }
      }
    }
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Unity auto-seed offer', () => {
  function toastHandlers(): { action: () => void; cancel: () => void } {
    const options: {
      action: { onClick: () => void }
      cancel: { onClick: () => void }
    } = toastFn.mock.calls[0]?.[1]
    return { action: options.action.onClick, cancel: options.cancel.onClick }
  }

  it('stops listening with the returned teardown', () => {
    const uninstall = installUnityAutoSeedOffer()
    expect(offerListener.current).toBeTypeOf('function')

    uninstall?.()

    expect(offerUnsub).toHaveBeenCalledTimes(1)
  })

  it('installs nothing where the bridge is absent', () => {
    vi.stubGlobal('window', { api: {} })
    expect(installUnityAutoSeedOffer()).toBeUndefined()
  })

  it('stores nothing until the question is answered', () => {
    installUnityAutoSeedOffer()
    offerListener.current?.({ repoId: 'r1', worktreePath: '/wt/new' })
    expect(toastFn).toHaveBeenCalledTimes(1)
    expect(updateRepo).not.toHaveBeenCalled()
    expect(seedWorktreeCache).not.toHaveBeenCalled()
  })

  it('stores a yes and copies at once, without waiting for the save', async () => {
    updateRepo.mockReturnValue(new Promise(() => {}))
    installUnityAutoSeedOffer()
    offerListener.current?.({ repoId: 'r1', worktreePath: '/wt/new' })
    toastHandlers().action()
    await flush()
    expect(updateRepo).toHaveBeenCalledWith('r1', { unityAutoSeedCache: true }, { hostId: 'local' })
    expect(seedWorktreeCache).toHaveBeenCalledWith({ worktreePath: '/wt/new', sourcePath: '/repo' })
    expect(toastSuccess).toHaveBeenCalledTimes(1)
  })

  it('stores a no and never copies', async () => {
    installUnityAutoSeedOffer()
    offerListener.current?.({ repoId: 'r1', worktreePath: '/wt/new' })
    toastHandlers().cancel()
    await flush()
    expect(updateRepo).toHaveBeenCalledWith(
      'r1',
      { unityAutoSeedCache: false },
      { hostId: 'local' }
    )
    expect(seedWorktreeCache).not.toHaveBeenCalled()
  })

  it('still records the choice when the repo vanished, but skips the copy', async () => {
    installUnityAutoSeedOffer()
    offerListener.current?.({ repoId: 'r1', worktreePath: '/wt/new' })
    storeState = { ...storeState, repos: [] }
    toastHandlers().action()
    await flush()
    expect(updateRepo).toHaveBeenCalledTimes(1)
    expect(seedWorktreeCache).not.toHaveBeenCalled()
  })

  it('reports a refused copy with its reason', async () => {
    seedWorktreeCache.mockResolvedValue({ seeded: false, reason: 'source_editor_running' })
    installUnityAutoSeedOffer()
    offerListener.current?.({ repoId: 'r1', worktreePath: '/wt/new' })
    toastHandlers().action()
    await flush()
    expect(toastError).toHaveBeenCalledWith(expect.stringContaining('source_editor_running'))
  })

  it('absorbs a failed save and a failed copy', async () => {
    updateRepo.mockRejectedValue(new Error('offline'))
    seedWorktreeCache.mockRejectedValue(new Error('gone'))
    installUnityAutoSeedOffer()
    offerListener.current?.({ repoId: 'r1', worktreePath: '/wt/new' })
    toastHandlers().action()
    await flush()
    expect(toastSuccess).not.toHaveBeenCalled()
    expect(toastError).not.toHaveBeenCalled()
  })
})
