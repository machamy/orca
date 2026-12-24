import type { ComponentProps } from 'react'
import { ProviderSettings as UpstreamProviderSettings } from './account-switching-behavior'
import { ClaudeApiKeyAddButton } from './claude/claude-api-key-add-button'
import { withoutPastedCredentials } from './claude/claude-pasted-credential-row'

/** Fork: our button for pasting a key, then upstream's dialog, which offers accounts to switch to. */
export function ProviderSettings({
  provider,
  model
}: ComponentProps<typeof UpstreamProviderSettings>): React.JSX.Element {
  return (
    <>
      {provider === 'claude' && <ClaudeApiKeyAddButton model={model} />}
      <UpstreamProviderSettings
        provider={provider}
        model={{
          ...model,
          visibleClaudeAccounts: withoutPastedCredentials(model.visibleClaudeAccounts)
        }}
      />
    </>
  )
}
