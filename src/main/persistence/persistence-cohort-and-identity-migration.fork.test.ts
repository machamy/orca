import { closeTestStores, testState, createStore } from './persistence-test-harness'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { rmSync, mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { getDefaultWorkspaceSession } from '../../shared/orca-profiles/constants'
import { worktreeWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import './profile-state/startup/profile-state-store-factory'
import { hostWorktreeTarget } from '../../shared/worktree/host-qualified-identity'
import type { TerminalTab } from '../../shared/workspace-layout/terminal-tab-types'

const localTarget = (id: string) => hostWorktreeTarget({ id, hostId: 'local' })

const makeTerminalTab = (
  tab: Pick<TerminalTab, 'id' | 'worktreeId' | 'startupCwd'>
): TerminalTab => ({
  ptyId: null,
  title: 'Terminal',
  customTitle: null,
  color: null,
  sortOrder: 0,
  createdAt: 1,
  ...tab
})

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

describe('migrateWorktreeIdentity (fork)', () => {
  const OLD = 'repo1::/ws/cunner'
  const NEW = 'repo1::/ws/worktree-creation-spinner'
  const OTHER = 'repo1::/ws/other'

  beforeEach(() => {
    testState.dir = mkdtempSync(join(tmpdir(), 'orca-test-'))
  })

  afterEach(async () => {
    await closeTestStores()
    rmSync(testState.dir, { recursive: true, force: true })
  })

  it('moves the absolute paths saved in the session into the renamed folder', async () => {
    const store = await createStore()
    store.parts.sessionSnapshots.setWorkspaceSession({
      ...getDefaultWorkspaceSession(),
      activeRepoId: 'repo1',
      activeWorkspaceKey: worktreeWorkspaceKey(OLD),
      activeWorktreeId: OLD,
      activeTabId: 'inside',
      tabsByWorktree: {
        [OLD]: [
          makeTerminalTab({ id: 'inside', worktreeId: OLD, startupCwd: '/ws/cunner/src' }),
          makeTerminalTab({ id: 'outside', worktreeId: OLD, startupCwd: '/ws/cunner-notes' })
        ],
        [OTHER]: [makeTerminalTab({ id: 'other', worktreeId: OTHER, startupCwd: '/ws/cunner/src' })]
      },
      openFilesByWorktree: {
        [OLD]: [
          {
            filePath: '/ws/cunner/a.ts',
            relativePath: 'a.ts',
            worktreeId: OLD,
            language: 'typescript'
          }
        ]
      },
      activeFileIdByWorktree: { [OLD]: '/ws/cunner/a.ts' }
    })

    store.parts.metadata.migrateWorktreeIdentity(localTarget(OLD), NEW)

    const session = store.getWorkspaceSession()
    const startupCwds = (id: string) => session.tabsByWorktree[id]?.map((tab) => tab.startupCwd)
    expect(startupCwds(OLD)).toBeUndefined()
    expect(startupCwds(NEW)).toEqual(['/ws/worktree-creation-spinner/src', '/ws/cunner-notes'])
    expect(startupCwds(OTHER)).toEqual(['/ws/cunner/src'])
    expect(session.openFilesByWorktree?.[NEW]?.[0]?.filePath).toBe(
      '/ws/worktree-creation-spinner/a.ts'
    )
    expect(session.activeFileIdByWorktree?.[NEW]).toBe('/ws/worktree-creation-spinner/a.ts')
  })
})
