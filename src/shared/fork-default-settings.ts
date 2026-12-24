import { DEFAULT_AGENT_MODEL_BADGE } from './agent-model-badge-settings'
import type { ForkGlobalSettings } from './fork-global-settings'

export const FORK_DEFAULT_SETTINGS = {
  browserMarkdownEditorHandoff: true,
  agentModelBadge: { ...DEFAULT_AGENT_MODEL_BADGE }
} satisfies Partial<ForkGlobalSettings>
