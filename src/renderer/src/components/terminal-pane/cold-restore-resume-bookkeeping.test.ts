import { describe, expect, it, vi } from 'vitest'
import type { AgentProviderSessionMetadata } from '../../../../shared/agent-session/lifecycle/agent-session-resume'
import { applyResumedAgentBookkeeping } from './cold-restore-resume-bookkeeping'
import { acceptedAgentStatuses } from '@/store/slices/agent-status/status-ownership/accepted-agent-statuses'
import type { AppState } from '@/store/types'
import type { AgentStatusEntry } from '../../../../shared/agent-status/contracts/agent-status-types'

const SESSION: AgentProviderSessionMetadata = {
  key: 'session_id',
  id: 'sess-1',
  transcriptPath: '/t/one.jsonl'
}

const ARGS = {
  cacheKey: 'pane-key',
  tabId: 'tab-1',
  worktreeId: 'r1::/wt',
  agent: 'claude' as const,
  providerSession: SESSION,
  launchToken: 'launch-1'
}

const WORKING: AgentStatusEntry = {
  state: 'working',
  prompt: '',
  updatedAt: 0,
  stateStartedAt: 0,
  paneKey: 'pane-key',
  stateHistory: []
}

function makeStore(existingStatus = false) {
  const calls: string[] = []
  return {
    calls,
    store: {
      recordAgentProviderSession: vi.fn<AppState['recordAgentProviderSession']>(() => {
        calls.push('record')
      }),
      agentStatusByPaneKey: acceptedAgentStatuses(existingStatus ? [['pane-key', WORKING]] : []),
      setAgentStatus: vi.fn<AppState['setAgentStatus']>(() => {
        calls.push('seed')
      })
    }
  }
}

describe('applyResumedAgentBookkeeping', () => {
  it('records the identity first, then seeds the status row, with exact payloads', () => {
    const { store, calls } = makeStore()
    applyResumedAgentBookkeeping(store, ARGS)

    expect(calls).toEqual(['record', 'seed'])
    expect(store.recordAgentProviderSession).toHaveBeenCalledWith(
      'pane-key',
      'claude',
      SESSION,
      undefined,
      { tabId: 'tab-1', worktreeId: 'r1::/wt' },
      { launchToken: 'launch-1' }
    )
    expect(store.setAgentStatus).toHaveBeenCalledWith(
      'pane-key',
      { state: 'done', prompt: '', agentType: 'claude', restoredUnconfirmed: true },
      undefined,
      undefined,
      { tabId: 'tab-1', worktreeId: 'r1::/wt' },
      { providerSession: SESSION, launchToken: 'launch-1' }
    )
  })

  it('leaves a pane that already has a status row alone', () => {
    const { store } = makeStore(true)
    applyResumedAgentBookkeeping(store, ARGS)

    expect(store.recordAgentProviderSession).not.toHaveBeenCalled()
    expect(store.setAgentStatus).not.toHaveBeenCalled()
  })
})
