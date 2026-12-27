import { tmpdir } from 'node:os'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import type { ProcessResult } from '@orca/process-host/process-spec'

vi.mock('../../../runtime/agent-session/environment/structured-agent-shell-environment', () => ({
  hostShellEnvironment: async () => ({})
}))

import { shutdownNotebookKernelsUnder } from '../../../notebook/running-notebook-kernels'
import {
  HOST_TEST_LOCATION,
  HOST_TEST_NOW,
  HOST_TEST_SESSION
} from '../host/testing/structured-agent-session-host-test-data.test-fixture'
import {
  createQueuedMessageTestRig,
  type QueuedMessageTestRig
} from '../host/testing/structured-agent-session-queued-message-rig.test-fixture'
import {
  runStructuredAgentSessionShellCommand,
  type StructuredShellCommandDeps
} from './structured-agent-session-shell-command'

type SendParams = Parameters<StructuredShellCommandDeps['host']['send']>[1]

const CLEAN: ProcessResult = {
  stdout: 'clean\n',
  stderr: '',
  code: 0,
  signal: null,
  timedOut: false
}

function harness(startsTurn: boolean) {
  const send = vi.fn(async (_caller: unknown, _params: SendParams) => ({ ok: true as const }))
  const appendItem = vi.fn(async () => undefined)
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the !cmd turn reads only the record, conversation fence, journal append and send.
  const host = {
    deps: {
      store: {
        getRecord: () => ({
          launchDirectory: '/repo',
          lease: { runtimeFence: 7 },
          location: HOST_TEST_LOCATION
        }),
        getConversation: () => ({ currentFence: 3 }),
        isSessionExplicitlyClosed: () => false
      },
      logger: { warn: vi.fn() }
    },
    conversation: async () => ({
      journal: {
        appendItem,
        reads: { newestTurn: async () => null, pendingSubmissions: async () => [] }
      }
    }),
    send
  } as unknown as StructuredShellCommandDeps['host']
  const deps: StructuredShellCommandDeps = { host, startsTurn, run: async () => CLEAN }
  return { deps, send, appendItem }
}

/** Runs a command in an open chat of the real host, and returns what it sent once `meanwhile` is over. */
async function sentAfter(
  meanwhile: (chat: {
    rig: QueuedMessageTestRig
    clock: { now: number }
    lists: { teammate: boolean; asleep: boolean }
  }) => Promise<unknown>,
  { teammate = false, asleep = false } = {}
) {
  const clock = { now: HOST_TEST_NOW }
  const lists = { teammate, asleep: false }
  const rig = await createQueuedMessageTestRig({
    restartable: true,
    now: () => clock.now,
    idleSweep: { intervalMs: 1_000_000_000 },
    usageLimitAutoContinue: {
      isEnabled: () => false,
      subscribe: () => () => {},
      isWorkspaceAsleep: () => lists.asleep
    },
    hostDeps: {
      resolveWorkspacePath: async () => tmpdir(),
      teammateListsChat: () => lists.teammate
    }
  })
  onTestFinished(() => rig.dispose())
  await rig.store.setSessionTabVisibility(HOST_TEST_SESSION, !teammate)
  await rig.store.backfillBackgroundSessions(() => false)
  await rig.settleAccepted(await rig.workingSend(), 'one')
  lists.asleep = asleep
  const send = vi.spyOn(rig.host, 'send')
  await runStructuredAgentSessionShellCommand(
    {
      host: rig.host,
      startsTurn: true,
      run: async () => {
        await meanwhile({ rig, clock, lists })
        return CLEAN
      }
    },
    HOST_TEST_SESSION,
    'npm test'
  )
  return Promise.all(send.mock.results.map(({ value }) => value))
}

describe('a !cmd turn', () => {
  it('sends the typed command once its output row is recorded', async () => {
    const { deps, send, appendItem } = harness(true)
    await expect(runStructuredAgentSessionShellCommand(deps, 's1', 'git status')).resolves.toEqual({
      ok: true
    })
    expect(appendItem).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledTimes(1)
    const [, params] = send.mock.calls[0]
    expect(params.envelope.sessionId).toBe('s1')
    expect(params.envelope.expectedRuntimeFence).toBe(7)
    expect(params.body).toEqual({
      kind: 'message',
      role: 'user',
      blocks: [{ type: 'text', text: '!git status' }]
    })
    expect(params.personsMessage).toBe(true)
    expect(appendItem.mock.invocationCallOrder[0]).toBeLessThan(send.mock.invocationCallOrder[0])
  })

  it('waits behind a running turn and names who typed it', async () => {
    const { deps, send } = harness(true)
    const typedBy = { by: 'device' as const, deviceId: 'd1' }
    await runStructuredAgentSessionShellCommand({ ...deps, typedBy }, 's1', 'git status')
    expect(send.mock.calls[0][1]).toMatchObject({
      delivery: 'queue-if-active',
      body: { typedBy }
    })
  })

  it('starts the agent of an open chat again when it came to rest meanwhile', async () => {
    const sent = await sentAfter(async ({ rig, clock }) => {
      clock.now += 31 * 60_000
      await rig.host.collaboratorsForTests().lifetime.idleSweep.tick()
      expect(rig.host.hasSession(HOST_TEST_SESSION)).toBe(false)
    })
    expect(sent).toMatchObject([{ ok: true }])
  })

  it('starts no agent in a chat closed meanwhile', async () => {
    const sent = await sentAfter(async ({ rig }) => {
      await rig.host.tabs.setSessionTabVisibility(HOST_TEST_SESSION, false)
      await rig.host.close(HOST_TEST_SESSION, 'user-close')
    })
    expect(sent).toEqual([])
  })

  it('starts no agent in a workspace put to sleep meanwhile, or being put to sleep', async () => {
    const asleep = await sentAfter(({ rig }) =>
      rig.host.sleepWorkspace(HOST_TEST_LOCATION.workspaceId, true)
    )
    expect(asleep).toEqual([])
    const fallingAsleep = await sentAfter(async ({ lists }) => {
      lists.asleep = true
    })
    expect(fallingAsleep).toEqual([])
  })

  it('answers a command typed into a chat that was asleep already', async () => {
    const sent = await sentAfter(async () => {}, { asleep: true })
    expect(sent).toMatchObject([{ ok: true }])
  })

  it("goes by a teammate's own list for a chat that only it holds", async () => {
    const open = await sentAfter(async () => {}, { teammate: true })
    expect(open).toMatchObject([{ ok: true }])
    const closed = await sentAfter(
      async ({ lists }) => {
        lists.teammate = false
      },
      { teammate: true }
    )
    expect(closed).toEqual([])
  })

  it('stops, and starts no agent, when the workspace it runs in is deleted', async () => {
    const { deps, send } = harness(true)
    const run = vi.fn<NonNullable<StructuredShellCommandDeps['run']>>(
      ({ signal }) =>
        new Promise((resolve) => {
          signal?.addEventListener('abort', () =>
            resolve({ stdout: '', stderr: '', code: null, signal: 'SIGTERM', timedOut: false })
          )
        })
    )
    const result = runStructuredAgentSessionShellCommand({ ...deps, run }, 's1', 'npm install')
    await vi.waitFor(() => expect(run).toHaveBeenCalled())

    await shutdownNotebookKernelsUnder('/repo')

    await expect(result).resolves.toEqual({ ok: true })
    expect(send).not.toHaveBeenCalled()
  })

  it('refuses the same command while it still runs', async () => {
    const { deps, appendItem } = harness(false)
    const first = runStructuredAgentSessionShellCommand(deps, 's1', 'npm test')
    const second = runStructuredAgentSessionShellCommand(deps, 's1', 'npm test')
    expect(await Promise.all([first, second])).toEqual([
      { ok: true },
      { ok: false, reason: 'working' }
    ])
    expect(appendItem).toHaveBeenCalledTimes(1)
    await expect(runStructuredAgentSessionShellCommand(deps, 's1', 'npm test')).resolves.toEqual({
      ok: true
    })
  })

  it('leaves the output for the next message when the setting is off', async () => {
    const { deps, send, appendItem } = harness(false)
    await runStructuredAgentSessionShellCommand(deps, 's1', 'git status')
    expect(appendItem).toHaveBeenCalledTimes(1)
    expect(send).not.toHaveBeenCalled()
  })
})
