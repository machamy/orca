import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import {
  AGENT_MODEL_BADGE_CORNERS,
  resolveAgentModelBadgeSettings,
  type AgentModelBadgeCorner
} from '../../../../../shared/agent-model-badge-settings'
import type { ForkTranslate } from '@/i18n/fork-translate'
import { useForkTranslate } from '@/i18n/use-fork-translate'
import { useTranslate } from '@/i18n/use-translate'
import { Label } from '../../ui/label'
import { Switch } from '../../ui/switch'
import { getExperimentalSearchEntry } from './experimental-search'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { SettingsSegmentedControl } from '../form-controls/SettingsFormControls'

function cornerLabel(corner: AgentModelBadgeCorner, forkT: ForkTranslate): string {
  switch (corner) {
    case 'top-left':
      return forkT('auto.components.settings.agentModelBadge.corner.topLeft', 'Top left')
    case 'top-right':
      return forkT('auto.components.settings.agentModelBadge.corner.topRight', 'Top right')
    case 'bottom-right':
      return forkT('auto.components.settings.agentModelBadge.corner.bottomRight', 'Bottom right')
  }
}

export function AgentModelBadgeExperimentalSetting({
  settings,
  updateSettings
}: {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
}): React.JSX.Element {
  const forkT = useForkTranslate()
  const entry = getExperimentalSearchEntry(useTranslate()).agentModelBadge
  const badge = resolveAgentModelBadgeSettings(settings.agentModelBadge)

  return (
    <SearchableSetting
      title={entry.title}
      description={entry.description}
      keywords={entry.keywords}
      className="space-y-3 py-2"
      id="agent-model-badge"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 shrink space-y-0.5">
          <Label>{entry.title}</Label>
          <p className="text-xs text-muted-foreground">
            {forkT(
              'auto.components.settings.agentModelBadge.copy',
              "Shows the agent's model and reasoning effort in a corner of each agent pane. A dimmed, italic badge means the values are what Orca launched with and the agent has not reported back — Codex changes its model in its own picker, which Orca cannot read. Right- or left-click the badge to move or hide it."
            )}
          </p>
        </div>
        <Switch
          checked={badge.enabled}
          aria-label={forkT(
            'auto.components.settings.agentModelBadge.toggleLabel',
            'Toggle model badge'
          )}
          onCheckedChange={() =>
            updateSettings({ agentModelBadge: { ...badge, enabled: !badge.enabled } })
          }
        />
      </div>
      {badge.enabled ? (
        <SettingsSegmentedControl
          value={badge.corner}
          onChange={(corner) => updateSettings({ agentModelBadge: { ...badge, corner } })}
          ariaLabel={forkT(
            'auto.components.settings.agentModelBadge.positionLabel',
            'Model badge position'
          )}
          size="sm"
          options={AGENT_MODEL_BADGE_CORNERS.map((corner) => ({
            value: corner,
            label: cornerLabel(corner, forkT)
          }))}
        />
      ) : null}
    </SearchableSetting>
  )
}
