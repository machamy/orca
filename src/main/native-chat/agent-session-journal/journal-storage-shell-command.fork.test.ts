import { expect, it } from 'vitest'
import { nativeChatShellCommandBody } from '../../../shared/native-chat/native-chat-shell-command'
import { storedItemBody } from './durable-rows/journal-storage-schema'
import { storageVerdict, strictStorage } from './durable-rows/journal-storage-strict'

it('keeps a saved chat with a `!cmd` row readable', () => {
  const run = { runId: 'run-1', text: '$ pwd\n/repo', readWith: 'message-1' }
  const body = nativeChatShellCommandBody(run)
  expect(storageVerdict(strictStorage(storedItemBody), body)).toBe('stored')
})
