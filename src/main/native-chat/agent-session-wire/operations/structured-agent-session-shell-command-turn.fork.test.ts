import { describe, expect, it, vi } from 'vitest'
import type { ProcessResult } from '@orca/process-host/process-spec'

vi.mock('../../../runtime/agent-session/environment/structured-agent-shell-environment', () => ({
  hostShellEnvironment: async () => ({})
}))

import {
  runStructuredAgentSessionShellCommand,
  type StructuredShellCommandDeps
} from './structured-agent-session-shell-command'

type SendParams = Parameters<StructuredShellCommandDeps['host']['send']>[1]

function harness(startsTurn: boolean) {
  const send = vi.fn(async (_caller: unknown, _params: SendParams) => ({ ok: true as const }))
  const appendItem = vi.fn(async () => undefined)
  const hasSession = vi.fn(() => true)
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the !cmd turn reads only the record, conversation fence, journal append and send.
  const host = {
    deps: {
      store: {
        getRecord: () => ({ launchDirectory: '/repo', lease: { runtimeFence: 7 } }),
        getConversation: () => ({ currentFence: 3 })
      },
      logger: { warn: vi.fn() }
    },
    conversation: async () => ({
      journal: {
        appendItem,
        reads: { newestTurn: async () => null, pendingSubmissions: async () => [] }
      }
    }),
    send,
    hasSession
  } as unknown as StructuredShellCommandDeps['host']
  const run = vi.fn(async (): Promise<ProcessResult> => ({
    stdout: 'clean\n',
    stderr: '',
    code: 0,
    signal: null,
    timedOut: false
  }))
  const deps: StructuredShellCommandDeps = { host, startsTurn, run }
  return { deps, send, appendItem, hasSession }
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

  it('keeps the output but starts no agent in a chat closed meanwhile', async () => {
    const { deps, send, appendItem, hasSession } = harness(true)
    hasSession.mockReturnValue(false)
    await runStructuredAgentSessionShellCommand(deps, 's1', 'git status')
    expect(appendItem).toHaveBeenCalledTimes(1)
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
