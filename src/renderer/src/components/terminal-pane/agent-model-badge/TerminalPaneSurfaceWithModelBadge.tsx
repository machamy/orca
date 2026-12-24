import type { TerminalPaneController } from '../controller/use-terminal-pane-controller'
import { TerminalPaneSurface as UpstreamTerminalPaneSurface } from '../controller/TerminalPaneSurface'
import { AgentModelBadgePortals } from './AgentModelBadgePortals'

/** Upstream's surface, with the model badge portaled into each agent pane. */
export function TerminalPaneSurface({
  controller
}: {
  controller: TerminalPaneController
}): React.JSX.Element {
  return (
    <>
      <UpstreamTerminalPaneSurface controller={controller} />
      <AgentModelBadgePortals controller={controller} />
    </>
  )
}
