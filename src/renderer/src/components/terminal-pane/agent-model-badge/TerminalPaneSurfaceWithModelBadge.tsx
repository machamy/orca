import type { TerminalPaneGroups } from '../controller/terminal-pane-groups'
import { TerminalPaneSurface as UpstreamTerminalPaneSurface } from '../controller/TerminalPaneSurface'
import { AgentModelBadgePortals } from './AgentModelBadgePortals'

/** Upstream's surface, with the model badge portaled into each agent pane. */
export function TerminalPaneSurface({ groups }: { groups: TerminalPaneGroups }): React.JSX.Element {
  return (
    <>
      <UpstreamTerminalPaneSurface groups={groups} />
      <AgentModelBadgePortals {...groups} />
    </>
  )
}
