import { EventEmitter } from 'node:events'
import type { IpcMain, IpcMainInvokeEvent } from 'electron'
import { expect, it, vi } from 'vitest'
import type { CodexAccessTokenResult } from '#shared/agent-accounts/codex/codex-access-token'
import { registerCodexAccessTokenHandler } from './codex-access-token-accounts'

vi.mock('electron', () => ({ ipcMain: {} }))

it('stops only the request of the window that cancels or closes', async () => {
  const handlers = new Map<string, Parameters<IpcMain['handle']>[1]>()
  const cancelled: string[] = []
  registerCodexAccessTokenHandler(
    {
      saveAccessToken: ({ label }, signal) =>
        new Promise<CodexAccessTokenResult>((resolve) =>
          signal.addEventListener('abort', () => {
            cancelled.push(label)
            resolve({ ok: false, failure: 'cancelled' })
          })
        )
    },
    { handle: (channel, handler) => void handlers.set(channel, handler) }
  )
  const openWindow = (id: number) => {
    const sender = Object.assign(new EventEmitter(), { id })
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the handlers read only the sender.
    const event = { sender } as unknown as IpcMainInvokeEvent
    return {
      sender,
      save: (label: string) =>
        handlers.get('codexAccounts:saveAccessToken')!(event, 'same-id', { label, token: 'at-x' }),
      cancel: () => handlers.get('codexAccounts:cancelAccessToken')!(event, 'same-id')
    }
  }
  const [first, second, third] = [openWindow(1), openWindow(2), openWindow(3)]
  const saves = [first.save('first'), second.save('second'), third.save('third')]

  first.cancel()
  expect(cancelled).toEqual(['first'])
  second.sender.emit('destroyed')
  expect(cancelled).toEqual(['first', 'second'])
  third.cancel()
  await Promise.all(saves)
  expect(third.sender.listenerCount('destroyed')).toBe(0)
})
