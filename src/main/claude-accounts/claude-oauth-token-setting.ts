/** Claude reads an OAuth token only from its environment; settings `env` reaches it per account. */
const OAUTH_TOKEN_ENV = 'CLAUDE_CODE_OAUTH_TOKEN'

function isEnvRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function envOf(settings: Record<string, unknown>): Record<string, unknown> {
  return isEnvRecord(settings.env) ? settings.env : {}
}

/** Fork: an account folder's settings with its own OAuth token added. */
export function withClaudeOAuthToken(
  settings: Record<string, unknown>,
  token: string
): Record<string, unknown> {
  return { ...settings, env: { ...envOf(settings), [OAUTH_TOKEN_ENV]: token } }
}

export function hasClaudeOAuthToken(settings: Record<string, unknown>): boolean {
  return typeof envOf(settings)[OAUTH_TOKEN_ENV] === 'string'
}
