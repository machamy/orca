import type { AgentModelBadgeSettings } from './agent-model-badge-settings'

/** Fork-only settings, kept apart so global-settings-types.ts tracks upstream line for line. */
export type ForkGlobalSettings = {
  /** Embedded-browser markdown file URLs open in the editor. Off restores upstream's raw
   *  rendering for markdown only: notebooks always open in the editor. */
  browserMarkdownEditorHandoff?: boolean
  /** Pane-corner badge naming the agent's current model and reasoning effort.
   *  Absent means the default (on, bottom-right): see resolveAgentModelBadgeSettings. */
  agentModelBadge?: AgentModelBadgeSettings
  /** Automatic checks for official Orca releases. Absent means off: a fork build reads as older
   *  than the same upstream release, so the official build was offered over it. */
  officialUpdateChecks?: boolean
  /** A chat's `!cmd` starts an agent turn on its output, as Claude Code does. Absent means on;
   *  off leaves the output to ride along with the next message. */
  nativeChatShellCommandStartsTurn?: boolean
}
