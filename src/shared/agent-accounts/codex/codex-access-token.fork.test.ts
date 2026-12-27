import { expect, it } from 'vitest'
import { sanitizeCrashReportString } from '../../crash-reporting/crash-report-redaction'
import { isCodexAccessTokenLabelSecret } from './codex-access-token'

const TOKEN = 'at-0123456789abcdefghijklmnop'

it('tells a pasted token from a name', () => {
  const secret = (label: string): boolean => isCodexAccessTokenLabelSecret(label, TOKEN)
  expect(
    [TOKEN, `mine ${TOKEN}`, TOKEN.slice(0, 15), 'at-another0token0pasted0here'].map(secret)
  ).toEqual([true, true, true, true])
  expect(
    ['Team token', '팀 토큰', 'at-home', 'at-the-office-of-the-design-team'].map(secret)
  ).toEqual([false, false, false, false])
})

it('takes access tokens out of crash reports and leaves words with at- in them', () => {
  expect(sanitizeCrashReportString(`refused ${TOKEN}, "${TOKEN}"`)).not.toContain('0123456789')
  const plain = 'format-at-rule-2026-with-many-words, at-rule-empty-line-before'
  expect(sanitizeCrashReportString(plain)).toBe(plain)
})
