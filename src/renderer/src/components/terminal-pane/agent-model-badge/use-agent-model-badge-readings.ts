/**
 * Fork: keeps each agent pane's model/effort badge current.
 *
 * Resampled on each source's change signal: the statusline feed, the agent status
 * store, and output parsed by Claude panes, whose TUI frame has no event of its own.
 * Only Claude panes are serialized — no other agent's screen is parseable, so
 * reading it would cost a full screen dump for nothing.
 */

import { useEffect, useRef, useState } from 'react'
import type { ManagedPane } from '@/lib/pane-manager/pane-manager-types'
import type { AgentType } from '../../../../../shared/agent-status/contracts/agent-status-types'
import { makePaneKey } from '../../../../../shared/workspace-layout/stable-pane-id'
import { useAppStore } from '@/store/index'
import { readAgentModelBadge, type AgentModelBadgeReading } from './agent-model-badge-reading'
import {
  ensureAgentModelBadgeStatusLineFeed,
  readAgentModelBadgeStatusLine
} from './agent-model-badge-statusline-feed'
import { installAgentModelBadgeSampleTriggers } from './agent-model-badge-sample-triggers'

export type AgentModelBadgeReadings = Readonly<Record<number, AgentModelBadgeReading>>

const EMPTY_READINGS: AgentModelBadgeReadings = Object.freeze({})

function sameReading(
  a: AgentModelBadgeReading | undefined,
  b: AgentModelBadgeReading | undefined
): boolean {
  return (
    a?.modelLabel === b?.modelLabel &&
    a?.effortLabel === b?.effortLabel &&
    a?.observed === b?.observed
  )
}

function sameReadings(a: AgentModelBadgeReadings, b: AgentModelBadgeReadings): boolean {
  const aKeys = Object.keys(a)
  return (
    aKeys.length === Object.keys(b).length &&
    aKeys.every((key) => sameReading(a[Number(key)], b[Number(key)]))
  )
}

export function useAgentModelBadgeReadings(args: {
  tabId: string
  managedPanes: readonly ManagedPane[]
  agentByLeaf: Readonly<Record<string, AgentType>>
  enabled: boolean
}): AgentModelBadgeReadings {
  const { tabId, managedPanes, agentByLeaf, enabled } = args
  const [readings, setReadings] = useState<AgentModelBadgeReadings>(EMPTY_READINGS)
  // Why refs: the pane array changes identity on each layout render, so the
  // triggers re-install only when the signature of panes and agents changes.
  const panesRef = useRef(managedPanes)
  const agentByLeafRef = useRef(agentByLeaf)
  const paneSignature = managedPanes
    .map((pane) => `${pane.id}:${pane.leafId}:${agentByLeaf[pane.leafId] ?? ''}`)
    .join('|')
  useEffect(() => {
    panesRef.current = managedPanes
    agentByLeafRef.current = agentByLeaf
  }, [managedPanes, agentByLeaf])

  useEffect(() => {
    if (!enabled) {
      setReadings((previous) => (previous === EMPTY_READINGS ? previous : EMPTY_READINGS))
      return
    }
    ensureAgentModelBadgeStatusLineFeed()
    const sample = (): void => {
      const state = useAppStore.getState()
      const next: Record<number, AgentModelBadgeReading> = {}
      for (const pane of panesRef.current) {
        const agent = agentByLeafRef.current[pane.leafId]
        if (!agent) {
          continue
        }
        const paneKey = makePaneKey(tabId, pane.leafId)
        const status = state.agentStatusByPaneKey.get(paneKey)
        // Why first: the statusline is the only feed that follows a mid-session `/model`.
        const live = agent === 'claude' ? readAgentModelBadgeStatusLine(paneKey) : undefined
        const reading = readAgentModelBadge({
          agent,
          reportedModel: live?.model ?? status?.model,
          reportedEffort:
            live?.effort ?? (agent === 'claude' ? status?.providerSession?.effort : undefined),
          screen: agent === 'claude' ? pane.serializeAddon.serialize({ scrollback: 0 }) : null,
          persisted: state.settings?.nativeChatSessionOptions
        })
        if (reading) {
          next[pane.id] = reading
        }
      }
      setReadings((previous) => (sameReadings(previous, next) ? previous : next))
    }
    sample()
    return installAgentModelBadgeSampleTriggers({
      screenPanes: panesRef.current.filter(
        (pane) => agentByLeafRef.current[pane.leafId] === 'claude'
      ),
      sample
    })
  }, [enabled, tabId, paneSignature])

  return readings
}
