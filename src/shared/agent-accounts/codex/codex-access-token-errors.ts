const FAILURES = [
  'expired',
  'revoked',
  'forbidden',
  'invalid',
  'timeout',
  'cli-missing',
  'cli-outdated',
  'failed'
] as const

/** Fork: why `codex login --with-access-token` refused a token; the Accounts pane translates each kind. */
export type CodexAccessTokenFailure = (typeof FAILURES)[number]

function isCodexAccessTokenFailure(value: string): value is CodexAccessTokenFailure {
  return FAILURES.some((failure) => failure === value)
}

const PREFIX = 'Codex access token sign-in failed'
const MESSAGE_RE = /Codex access token sign-in failed \(([a-z-]+)\)\.(?:\s+(.*))?$/s

const FAILURE_PATTERNS: [CodexAccessTokenFailure, RegExp][] = [
  ['cli-outdated', /unexpected argument|unrecognized (?:argument|option)|wasn't expected/i],
  ['expired', /expired/i],
  ['revoked', /revoked|invalidated|deactivated|token_revoked|no longer valid/i],
  [
    'forbidden',
    /\b40[13]\b|unauthori[sz]ed|forbidden|permission|not allowed|access denied|not a member/i
  ],
  [
    'invalid',
    /decode|jwt|malformed|invalid (?:credential|token|format|base64|signature)|signature/i
  ]
]

export function classifyCodexAccessTokenFailure(output: string): CodexAccessTokenFailure {
  return FAILURE_PATTERNS.find(([, pattern]) => pattern.test(output))?.[0] ?? 'failed'
}

export function codexAccessTokenErrorMessage(
  failure: CodexAccessTokenFailure,
  detail?: string
): string {
  const tail = detail?.trim()
  return `${PREFIX} (${failure}).${tail ? ` ${tail}` : ''}`
}

export function parseCodexAccessTokenError(
  message: string
): { failure: CodexAccessTokenFailure; detail: string | null } | null {
  const match = MESSAGE_RE.exec(message)
  const failure = match?.[1]
  if (!failure || !isCodexAccessTokenFailure(failure)) {
    return null
  }
  return { failure, detail: match[2]?.trim() || null }
}
