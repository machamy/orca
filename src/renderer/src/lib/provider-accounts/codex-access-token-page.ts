import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { CODEX_ACCESS_TOKEN_PAGE_URL } from '#shared/agent-accounts/codex/codex-access-token'

/** Opens the page that issues tokens in this computer's own browser, never in a workspace's or a remote host's. */
export function openCodexAccessTokenPage(): void {
  openAppHttpLink(CODEX_ACCESS_TOKEN_PAGE_URL, { destination: 'system', localSource: true })
}
