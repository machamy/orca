/**
 * Fork: mounts one model/effort badge into each agent pane's own container, so a
 * split showing Claude beside Codex names both rather than only the focused one.
 */

import { useCallback } from 'react'
import { createPortal } from 'react-dom'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import {
  resolveAgentModelBadgeSettings,
  type AgentModelBadgeCorner
} from '../../../../../shared/agent-model-badge-settings'
import { AgentModelBadge } from './AgentModelBadge'
import { useAgentModelBadgeReadings } from './use-agent-model-badge-readings'
import type { TerminalPaneGroups } from '../controller/terminal-pane-groups'

export function AgentModelBadgePortals({
  tabSurface,
  activeView,
  chat
}: Pick<TerminalPaneGroups, 'tabSurface' | 'activeView' | 'chat'>): React.JSX.Element | null {
  const { isVisible, tabId } = tabSurface
  const { managedPanes } = activeView
  const stored = useAppStoreKey('settings', (settings) => settings?.agentModelBadge)
  const updateSettings = appStoreActions.updateSettings
  const badge = resolveAgentModelBadgeSettings(stored)
  const readings = useAgentModelBadgeReadings({
    tabId,
    managedPanes,
    agentByLeaf: chat.tabAgentTypeByLeaf,
    enabled: badge.enabled && isVisible
  })

  const moveToCorner = useCallback(
    (corner: AgentModelBadgeCorner) => {
      void updateSettings({ agentModelBadge: { enabled: true, corner } })
    },
    [updateSettings]
  )
  const hide = useCallback(() => {
    void updateSettings({ agentModelBadge: { enabled: false, corner: badge.corner } })
  }, [badge.corner, updateSettings])

  if (!badge.enabled || !isVisible) {
    return null
  }

  return (
    <>
      {managedPanes.map((pane) => {
        const reading = readings[pane.id]
        if (!reading) {
          return null
        }
        return createPortal(
          <AgentModelBadge
            reading={reading}
            corner={badge.corner}
            onMoveToCorner={moveToCorner}
            onHide={hide}
          />,
          pane.container,
          `agent-model-badge-${pane.id}`
        )
      })}
    </>
  )
}
