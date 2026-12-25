import {
  parseCodexAccessTokenError,
  type CodexAccessTokenFailure
} from '../../../../shared/agent-accounts/codex/codex-access-token-errors'
import { translate } from '@/i18n/i18n'

const COPY: Record<CodexAccessTokenFailure, [key: string, fallback: string]> = {
  expired: [
    'accounts.codex.accessToken.errors.expired',
    'This access token has expired. Create a new one in ChatGPT and try again.'
  ],
  revoked: [
    'accounts.codex.accessToken.errors.revoked',
    'This access token was revoked or is no longer valid. Create a new one in ChatGPT.'
  ],
  forbidden: [
    'accounts.codex.accessToken.errors.forbidden',
    'This access token is not allowed to use Codex. Check your workspace role and Codex access.'
  ],
  invalid: [
    'accounts.codex.accessToken.errors.invalid',
    'That is not a valid Codex access token. Copy the whole token and try again.'
  ],
  timeout: [
    'accounts.codex.accessToken.errors.timeout',
    'Signing in with the access token took too long. Please try again.'
  ],
  'cli-missing': [
    'accounts.codex.accessToken.errors.cliMissing',
    'Codex CLI not found. Install Codex and try again.'
  ],
  'cli-outdated': [
    'accounts.codex.accessToken.errors.cliOutdated',
    'This Codex CLI cannot sign in with an access token. Update Codex and try again.'
  ],
  failed: [
    'accounts.codex.accessToken.errors.failed',
    'Codex could not sign in with this access token.'
  ]
}

/** Fork: translated copy for a refused access-token login; null for any other Codex error. */
export function describeCodexAccessTokenError(message: string): string | null {
  const parsed = parseCodexAccessTokenError(message)
  if (!parsed) {
    return null
  }
  const [key, fallback] = COPY[parsed.failure] ?? COPY.failed
  const text = translate(key, fallback)
  return parsed.detail ? `${text} (${parsed.detail})` : text
}
