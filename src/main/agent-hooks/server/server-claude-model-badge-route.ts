// Fork: the statusline wrapper's model/effort posts for the pane badge
// (claude-statusline-model-badge.ts). One listener per process, like the server itself.
import type { ServerResponse } from 'node:http'
import { AgentHookServerClaudeStatusLineModel } from './server-claude-statusline-model'
import {
  CLAUDE_STATUSLINE_MODEL_PATHNAME,
  parseClaudeStatusLineModelBody,
  type ClaudeStatusLineModelReport
} from '../../../shared/claude-statusline-model-badge'

let listener: ((report: ClaudeStatusLineModelReport) => void) | null = null

export function setClaudeStatusLineModelListener(
  next: ((report: ClaudeStatusLineModelReport) => void) | null
): void {
  listener = next
}

/** Answers the wrapper's post; false when the request is not this route. */
export function handleClaudeStatusLineModelRequest(
  pathname: string,
  body: unknown,
  res: ServerResponse
): boolean {
  if (pathname !== CLAUDE_STATUSLINE_MODEL_PATHNAME) {
    return false
  }
  const report = parseClaudeStatusLineModelBody(body)
  if (report) {
    listener?.(report)
  }
  res.writeHead(204)
  res.end()
  return true
}

/** Fork: the lifecycle reaches the route through `this`, keeping upstream's file to one call. */
export abstract class AgentHookServerClaudeModelRoute extends AgentHookServerClaudeStatusLineModel {
  /** Upstream's post-owner-init 404 for stale status hooks, then the fork's model route; true = response sent. */
  protected endBeforeStatusRoutes(
    statusCurrent: boolean,
    pathname: string,
    body: unknown,
    res: ServerResponse
  ): boolean {
    if (!statusCurrent) {
      res.writeHead(404)
      res.end()
      return true
    }
    return handleClaudeStatusLineModelRequest(pathname, body, res)
  }
}
