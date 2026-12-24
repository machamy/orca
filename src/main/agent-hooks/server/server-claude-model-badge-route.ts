import { AgentHookServerClaudeStatusLineModel as UpstreamStatusLineModel } from './server-claude-statusline-model'
import {
  parseClaudeStatusLineModelBody,
  type ClaudeStatusLineModelReport
} from '../../../shared/claude-statusline-model-badge'

let listener: ((report: ClaudeStatusLineModelReport) => void) | null = null

/** Receives the model and effort the statusline wrapper posts for the pane badge. */
export function setClaudeStatusLineModelListener(
  next: ((report: ClaudeStatusLineModelReport) => void) | null
): void {
  listener = next
}

export abstract class AgentHookServerClaudeStatusLineModel extends UpstreamStatusLineModel {
  /** Upstream asks this about every statusline post, so the badge needs no line in its router. */
  protected override acceptsClaudeRoute(body: unknown): boolean {
    const accepted = super.acceptsClaudeRoute(body)
    const report = accepted ? parseClaudeStatusLineModelBody(body) : null
    if (report) {
      listener?.(report)
    }
    return accepted
  }
}
