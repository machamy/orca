import { useState } from 'react'
import { KeyRound, MonitorSmartphone } from 'lucide-react'
import { useForkTranslate } from '@/i18n/use-fork-translate'
import { Button } from '../../../ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '../../../ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '../../../ui/tooltip'
import type { AccountsPaneSectionModel } from '../accounts-pane-types'
import { canPasteAccountCredential } from '../claude/claude-api-key-account-dialog'
import { CodexAccessTokenDialog } from './codex-access-token-dialog'
import { CodexDeviceCodeDialog } from './codex-device-code-dialog'
import { canUseCodexDeviceCode, useCodexDeviceSignIn } from './use-codex-device-sign-in'

/** Fork: the ways to add a Codex account besides upstream's browser sign-in button next to it. */
export function CodexOtherSignInsMenu({
  model
}: {
  model: AccountsPaneSectionModel
}): React.JSX.Element | null {
  const forkT = useForkTranslate()
  const [pastingToken, setPastingToken] = useState(false)
  const deviceSignIn = useCodexDeviceSignIn(model)
  if (!canPasteAccountCredential(model)) {
    return null
  }
  const label = forkT('accounts.codex.otherSignIns', 'Other ways to add an account')
  return (
    <>
      <DropdownMenu modal={false}>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild disabled={model.codexAction !== 'idle'}>
              <Button variant="ghost-muted" size="icon-xs" aria-label={label} className="size-8">
                <KeyRound className="size-4" />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={4}>
            {label}
          </TooltipContent>
        </Tooltip>
        <DropdownMenuContent align="end">
          {canUseCodexDeviceCode(model) && (
            <DropdownMenuItem onSelect={deviceSignIn.start}>
              <MonitorSmartphone className="size-3.5" />
              {forkT('accounts.codex.deviceCode.add', 'Sign in with a device code')}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => setPastingToken(true)}>
            <KeyRound className="size-3.5" />
            {forkT('accounts.codex.accessToken.add', 'Add access token')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <CodexDeviceCodeDialog signIn={deviceSignIn} />
      <CodexAccessTokenDialog model={model} open={pastingToken} onOpenChange={setPastingToken} />
    </>
  )
}
