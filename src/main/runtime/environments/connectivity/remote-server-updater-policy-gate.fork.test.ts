import { expect, it, vi } from 'vitest'
import {
  REMOTE_SERVER_UPDATE_CAPABILITY,
  REMOTE_SERVER_UPDATE_PINNED_CAPABILITY
} from '../../../../shared/remote-runtime/host-catalog/remote-server-update'
import type { RemoteServerPolicyContext } from '../../../updater/releases/remote-server-release-policy'
import {
  enforceRemoteServerUpdaterPolicy,
  type RemoteServerUpdaterPolicyMethod
} from './remote-server-updater-policy-gate'

vi.mock('electron', () => ({ app: { isPackaged: true, getVersion: () => '2.0.0' } }))

const MANAGED: RemoteServerPolicyContext = {
  teamPolicy: { orgIds: ['org'], updateChannel: 'stable', updateDelayDays: 3 },
  emergencyFloor: null,
  memberChannel: null,
  getUpdateDelayDays: () => 7
}

function gate(
  method: RemoteServerUpdaterPolicyMethod,
  params: unknown,
  policy: RemoteServerPolicyContext = MANAGED
) {
  const askGitHub = vi.fn(async () => ({ kind: 'unavailable' as const }))
  const decision = enforceRemoteServerUpdaterPolicy({
    method,
    params,
    runtimeId: 'host',
    getPolicyContext: () => policy,
    getHostStatus: async () => ({
      runtimeId: 'host',
      rendererGraphEpoch: 1,
      graphStatus: 'ready',
      authoritativeWindowId: null,
      liveTabCount: 0,
      liveLeafCount: 0,
      appVersion: '1.4.324-machamy.41.0.internal.1798000000000.0123456789ab',
      hostPlatform: 'darwin',
      capabilities: [REMOTE_SERVER_UPDATE_CAPABILITY, REMOTE_SERVER_UPDATE_PINNED_CAPABILITY],
      remoteUpdateSupport: { installMode: 'interactive', automatic: true, reason: 'available' }
    }),
    resolveTarget: askGitHub
  })
  return { decision, askGitHub }
}

// Its folder holds versions that no official release, delay or team rule knows.
it('leaves an internal host to its own folder', async () => {
  const check = gate('updater.check', { targetTag: 'v1.4.321' })
  await expect(check.decision).resolves.toMatchObject({ kind: 'forward', params: {} })
  expect(check.askGitHub).not.toHaveBeenCalled()

  const install = { expectedVersion: '1.4.325-machamy.41.1.internal.1798100000000.ba9876543210' }
  await expect(gate('updater.install', install).decision).resolves.toMatchObject({
    kind: 'forward',
    params: install
  })
})

it('still honors a team that turned updates off', async () => {
  const policy = { ...MANAGED, teamPolicy: { orgIds: ['org'], disableUpdates: true } }
  const { decision } = gate('updater.check', {}, policy)
  await expect(decision).resolves.not.toMatchObject({ kind: 'forward' })
})
