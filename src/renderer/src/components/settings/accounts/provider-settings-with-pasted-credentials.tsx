import type { ComponentProps } from 'react'
import { isPastedCredentialAccount } from '../../../../../shared/agent-accounts/pasted-credential'
import { ProviderSettings as UpstreamProviderSettings } from './account-switching-behavior'
import { ClaudeApiKeyAddButton } from './claude/claude-api-key-add-button'
import { CodexAccessTokenAddButton } from './codex/codex-access-token-add-button'

/** Fork: our button for pasting a key, then upstream's dialog, which offers accounts to switch to. */
export function ProviderSettings({
  provider,
  model
}: ComponentProps<typeof UpstreamProviderSettings>): React.JSX.Element {
  return (
    <>
      {provider === 'claude' && <ClaudeApiKeyAddButton model={model} />}
      {provider === 'codex' && <CodexAccessTokenAddButton model={model} />}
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
