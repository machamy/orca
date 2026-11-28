import { closeTestStores, testState, createStore } from './persistence-test-harness'
import { makeTerminalTab } from './persistence-session-fixtures'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { rmSync, mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { getDefaultWorkspaceSession } from '../../shared/orca-profiles/constants'
import { worktreeWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import './profile-state/startup/profile-state-store-factory'
import { hostWorktreeTarget } from '../../shared/worktree/host-qualified-identity'

const localTarget = (id: string) => hostWorktreeTarget({ id, hostId: 'local' })

const { loadUserSshConfigMock, sshConfigHostsToTargetsMock } = vi.hoisted(() => ({
  loadUserSshConfigMock: vi.fn(),
  sshConfigHostsToTargetsMock: vi.fn()
}))

vi.mock('../ssh/config/ssh-config-parser', () => ({
  loadUserSshConfig: loadUserSshConfigMock,
  sshConfigHostsToTargets: sshConfigHostsToTargetsMock
}))
const { trackMock, getCohortAtEmitMock } = vi.hoisted(() => ({
  trackMock: vi.fn(),
  getCohortAtEmitMock: vi.fn()
}))

vi.mock('electron', () => ({
  app: {
    getPath: () => testState.dir
  },
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString: (plaintext: string) => Buffer.from(`encrypted:${plaintext}`, 'utf-8'),
    decryptString: (ciphertext: Buffer) => {
      const decoded = ciphertext.toString('utf-8')
      if (!decoded.startsWith('encrypted:')) {
        throw new Error('invalid ciphertext')
      }
      return decoded.slice('encrypted:'.length)
    }
  }
}))

vi.mock('../telemetry/client', () => ({
  track: trackMock
}))

vi.mock('../telemetry/cohort-classifier', () => ({
  getCohortAtEmit: getCohortAtEmitMock
}))

describe('Store.migrateWorktreeIdentity (fork)', () => {
  const OLD = 'repo1::/ws/cunner'
  const NEW = 'repo1::/ws/worktree-creation-spinner'

  beforeEach(() => {
    testState.dir = mkdtempSync(join(tmpdir(), 'orca-test-'))
  })

  afterEach(async () => {
    await closeTestStores()
    rmSync(testState.dir, { recursive: true, force: true })
  })

  // Why: `moveKey`/`moveSessionKey` assign into the destination without checking
  // it, so anything already there is discarded with no error and no log line.
  it("does not discard the destination worktree's tabs on a colliding re-key", async () => {
    const store = await createStore()
    const A = 'repo1::/ws/alpha'
    const B = 'repo1::/ws/beta'
    store.setWorkspaceSession({
      ...getDefaultWorkspaceSession(),
      activeRepoId: 'repo1',
      activeWorkspaceKey: worktreeWorkspaceKey(A),
      activeWorktreeId: A,
      activeTabId: 'a1',
      tabsByWorktree: {
        [A]: [makeTerminalTab({ id: 'a1', worktreeId: A })],
        [B]: [makeTerminalTab({ id: 'b1', worktreeId: B })]
      }
    })

    store.migrateWorktreeIdentity(localTarget(A), B)

    const tabs = store.getWorkspaceSession().tabsByWorktree ?? {}
    const ids = (tabs[B] ?? []).map((tab) => tab.id).sort()
    expect(ids).toEqual(['a1', 'b1'])
  })

  // Fork: a restart must not hydrate the swapped workspace pointing at the other checkout.
  it('remaps the active file path into the new worktree home', async () => {
    const store = await createStore()
    store.setWorkspaceSession({
      ...getDefaultWorkspaceSession(),
      activeRepoId: 'repo1',
      activeWorkspaceKey: worktreeWorkspaceKey(OLD),
      activeWorktreeId: OLD,
      activeFileIdByWorktree: { [OLD]: '/ws/cunner/a.ts' }
    })

    store.migrateWorktreeIdentity(localTarget(OLD), NEW)

    const session = store.getWorkspaceSession()
    expect(session.activeFileIdByWorktree?.[OLD]).toBeUndefined()
    expect(session.activeFileIdByWorktree?.[NEW]).toBe('/ws/worktree-creation-spinner/a.ts')
  })
})
