import type { ComponentProps } from 'react'
import { isPastedCredentialAccount } from '#shared/agent-accounts/pasted-credential'
import { ProviderSettings as UpstreamProviderSettings } from './account-switching-behavior'
import { ClaudeApiKeyAddButton } from './claude/claude-api-key-add-button'
import { CodexOtherSignInsMenu } from './codex/codex-other-sign-ins-menu'

/** Fork: our button for the other ways to sign in, then upstream's dialog, which offers accounts to switch to. */
export function ProviderSettings({
  provider,
  model
}: ComponentProps<typeof UpstreamProviderSettings>): React.JSX.Element {
  return (
    <>
      {provider === 'claude' && <ClaudeApiKeyAddButton model={model} />}
      {provider === 'codex' && <CodexOtherSignInsMenu model={model} />}
      <UpstreamProviderSettings
        provider={provider}
        model={{
          ...model,
          visibleClaudeAccounts: model.visibleClaudeAccounts.filter(
            (account) => !isPastedCredentialAccount(account)
          ),
          visibleCodexAccounts: model.visibleCodexAccounts.filter(
            (account) => !isPastedCredentialAccount(account)
          )
        }}
      />
    </>
  )
}
