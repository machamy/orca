import { savedClaudeCredentialOf } from './claude/claude-saved-credential'
import { isCodexAccessTokenAccount } from './codex/codex-access-token'

/** Fork: an account on a pasted key or token. Only a person moves onto one: its cost can land on a team's bill. */
export function isPastedCredentialAccount(account: object): boolean {
  return savedClaudeCredentialOf(account) !== null || isCodexAccessTokenAccount(account)
}
