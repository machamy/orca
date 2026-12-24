// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ConnectPanePtySession } from './connect-pane-pty-session'
import type { ColdRestoreAgentResumeStartup, FreshSpawnOptions } from './startup/fresh-spawn-types'

// Upstream's half: main or the window starts a terminal and the pane attaches to it.
const upstream = vi.hoisted(() => ({
  resume: vi.fn<(paneKey: string, options: FreshSpawnOptions) => Promise<string | null>>(),
  startFresh: vi.fn<(paneKey: string) => Promise<string | null>>()
}))
vi.mock('./deferred-cold-restore-and-snapshot', () => ({
  bindDeferredColdRestoreAndSnapshot: (session: ConnectPanePtySession) => {
    session.spawnColdRestoreAgentResume = (_startup, options = {}) =>
      upstream.resume(session.cacheKey, options)
  }
}))
vi.mock('./spawn/main-pane-start-request', () => ({
  startPaneThroughMainThenAttach: (session: ConnectPanePtySession) =>
    upstream.startFresh(session.cacheKey)
}))

import { useAppStore } from '@/store'
import { settlePaneStartOwner } from '@/store/terminals/tabs/creation/pane-start-owner'
import { bindDeferredColdRestoreAndSnapshot } from './cold-restore-resume-claim-gate'

const PANE_A = 'tab-a:11111111-1111-4111-8111-111111111111'
const PANE_B = 'tab-b:22222222-2222-4222-8222-222222222222'
const PANE_OF_WINDOW = 'tab-c:33333333-3333-4333-8333-333333333333'

function resumePane(cacheKey: string, conversation: string): Promise<string | null> {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the gate reads only these fields of the pane.
  const session = {
    cacheKey,
    disposed: false,
    runtimeEnvironmentId: null,
    deps: { tabId: cacheKey.split(':')[0], worktreeId: 'r1::/wt' },
    getSleepingRecordForPane: () => null
  } as unknown as ConnectPanePtySession
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the gate reads only the agent and its conversation.
  const startup = {
    agent: 'claude',
    resumeProviderSession: { key: 'session_id', id: conversation }
  } as unknown as ColdRestoreAgentResumeStartup
  bindDeferredColdRestoreAndSnapshot(session)
  return session.spawnColdRestoreAgentResume(startup)
}

function mainAnswers(cacheKey: string, ptyId: string, outcome: 'restored' | null): void {
  useAppStore.setState({
    terminalPaneResumeOutcomesByPaneKey: outcome ? { [cacheKey]: { ptyId, outcome } } : {}
  })
}

const agentRow = (cacheKey: string): string | undefined =>
  useAppStore.getState().agentStatusByPaneKey.get(cacheKey)?.providerSession?.id
const savedConversation = (cacheKey: string): string | undefined =>
  useAppStore.getState().sleepingAgentSessionsByPaneKey[cacheKey]?.providerSession.id

describe('resuming a conversation after a restart', () => {
  beforeEach(() => {
    useAppStore.setState(useAppStore.getInitialState(), true)
    upstream.resume.mockReset()
    upstream.startFresh.mockReset().mockResolvedValue('pty-fresh')
  })

  it('lets one of two panes resume it, and the next one once that is over', async () => {
    let finish!: (ptyId: string) => void
    upstream.resume.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)))
    const first = resumePane(PANE_A, 'shared')

    await expect(resumePane(PANE_B, 'shared')).resolves.toBe('pty-fresh')
    expect(upstream.resume.mock.calls.map(([paneKey]) => paneKey)).toEqual([PANE_A])

    finish('pty-a')
    await first
    upstream.resume.mockResolvedValueOnce('pty-b')
    await expect(resumePane(PANE_B, 'shared')).resolves.toBe('pty-b')
  })

  it('gives the conversation free again when its start fails', async () => {
    upstream.resume.mockRejectedValueOnce(new Error('no terminal'))
    await expect(resumePane(PANE_A, 'failing')).rejects.toThrow('no terminal')

    upstream.resume.mockResolvedValueOnce('pty-b')
    await expect(resumePane(PANE_B, 'failing')).resolves.toBe('pty-b')
  })

  it('shows and saves the conversation of a resumed pane', async () => {
    upstream.resume.mockImplementationOnce(async (cacheKey) => {
      mainAnswers(cacheKey, 'pty-a', 'restored')
      return 'pty-a'
    })
    await resumePane(PANE_A, 'resumed')

    await vi.waitFor(() => expect(agentRow(PANE_A)).toBe('resumed'))
    expect(savedConversation(PANE_A)).toBe('resumed')
  })

  it.each([
    { answer: 'resumes', refuses: false, conversation: 'handed-back' },
    { answer: 'opens a plain shell', refuses: true, conversation: undefined }
  ])(
    'follows the window when main hands the start back and it $answer',
    async ({ refuses, conversation }) => {
      upstream.resume.mockImplementationOnce(async (cacheKey, options) => {
        settlePaneStartOwner(cacheKey, 'window')
        if (refuses) {
          options.onAgentResumeUnavailable?.()
        }
        return 'pty-window'
      })
      await resumePane(PANE_OF_WINDOW, 'handed-back')
      await new Promise((resolve) => setTimeout(resolve, 0))

      expect(agentRow(PANE_OF_WINDOW)).toBe(conversation)
      expect(savedConversation(PANE_OF_WINDOW)).toBe(conversation)
    }
  )

  it('claims nothing for a pane that got a plain shell', async () => {
    upstream.resume.mockImplementationOnce(async (cacheKey) => {
      mainAnswers(cacheKey, 'pty-a', null)
      return 'pty-a'
    })
    await resumePane(PANE_A, 'refused')
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(agentRow(PANE_A)).toBeUndefined()
    expect(savedConversation(PANE_A)).toBeUndefined()
  })
})
