import { forSignInWindow } from '../../codex-accounts/login/codex-sign-in-requests'
import type { IpcHandleRegistrar } from '../lazy-ipc-group'

/** Fork: account handlers that know which window asked, so one window can't cancel another's sign-in. */
export function forEachSignInWindow(ipc: IpcHandleRegistrar): IpcHandleRegistrar {
  return {
    handle: (channel, listener) =>
      ipc.handle(channel, (event, ...args) =>
        forSignInWindow(event.sender.id, () => listener(event, ...args))
      )
  }
}
