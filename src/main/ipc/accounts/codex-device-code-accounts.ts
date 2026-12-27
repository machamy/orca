import { ipcMain, type IpcMain } from 'electron'
import type { ForkCodexAccountService } from '../../codex-accounts/fork-codex-account-service'
import { CODEX_DEVICE_CODE_PROMPT_CHANNEL } from '#shared/agent-accounts/codex/codex-device-code'
import { windowOwnedRequests } from './window-owned-requests'

/** Fork: signs a Codex account in on this device with a code approved elsewhere; only the asking window sees the code. */
export function registerCodexDeviceCodeHandler(
  codexAccounts: Pick<ForkCodexAccountService, 'signInWithDeviceCodeHere'>,
  ipc: Pick<IpcMain, 'handle'> = ipcMain
): void {
  const requests = windowOwnedRequests()
  ipc.handle(
    'codexAccounts:signInWithDeviceCode',
    ({ sender }, requestId: string, accountId?: string) =>
      requests.run(sender, requestId, (signal, onSaving) =>
        codexAccounts.signInWithDeviceCodeHere(accountId, signal, {
          onPrompt: (prompt) => {
            if (!signal.aborted) {
              sender.send(CODEX_DEVICE_CODE_PROMPT_CHANNEL, requestId, prompt)
            }
          },
          onSaving
        })
      )
  )
  ipc.handle('codexAccounts:cancelDeviceCode', ({ sender }, requestId: string) =>
    requests.cancel(sender, requestId)
  )
}
