// `!cmd` in a Chat UI composer: the host runs it and the chat shows the output. By default the
// typed `!cmd` then starts a turn carrying the output; with that turned off the output rides
// once with the person's next message.

import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect } from '@stablyai/playwright-test'
import { randomUUID } from 'node:crypto'
import type { Page } from '@stablyai/playwright-test'
import { test as base } from '../../desktop/electron-fixtures/orca-app'
import { waitForActiveWorktree, waitForSessionReady } from '../../desktop/renderer-probes/store'
import { buildFakeAgentCommandOverride } from '../session-fixtures/fake-agent-command-override'
import { createOrcaSessionId } from '../../../../src/shared/agent-session/identity/orca-session-address'
import {
  createStructuredAgentSessionOperationId,
  structuredAgentSessionCreateFingerprint
} from '../../../../src/shared/agent-session/lifecycle/operations/structured-agent-session-mutation'

// The POSIX stub wrapper has no verified .cmd equivalent.
const SUPPORTED = process.platform !== 'win32'
const SYSTEM_DIRS = ['/usr/bin', '/bin', '/usr/sbin', '/sbin']

type ClaudeStub = {
  command: string
  launchLog: string
  inputLog: string
}

function claudeStubPath(stub: ClaudeStub): string {
  return [path.dirname(stub.command), ...SYSTEM_DIRS].join(path.delimiter)
}

// Creates the chat on the host, as the CLI or a paired phone does.
async function createChatOnHost(page: Page, worktreeId: string): Promise<string> {
  const sessionId = createOrcaSessionId(randomUUID)
  const worktree = `id:${worktreeId}`
  const params = {
    envelope: {
      sessionId,
      clientOperationId: createStructuredAgentSessionOperationId(randomUUID),
      expectedRuntimeFence: null,
      payloadFingerprint: structuredAgentSessionCreateFingerprint({
        sessionId,
        worktree,
        agent: 'claude'
      })
    },
    worktree,
    agent: 'claude'
  }
  const reply = await page.evaluate(
    (p) => window.api.runtime.call({ method: 'agentSession.create', params: p }),
    params
  )
  expect(reply, JSON.stringify(reply)).toMatchObject({ ok: true })
  // A host-made chat has no tab until something reveals it.
  const revealed = await page.evaluate(
    (id) => window.api.runtime.call({ method: 'agentSession.reveal', params: { sessionId: id } }),
    sessionId
  )
  expect(revealed, JSON.stringify(revealed)).toMatchObject({ ok: true })
  return sessionId
}

async function openStubChat(page: Page, claudeCommand: string) {
  await waitForSessionReady(page)
  const worktreeId = await waitForActiveWorktree(page)
  await page.evaluate(async (command) => {
    await window.__store?.getState().updateSettings({
      nativeChatProviders: { claude: true, codex: true },
      defaultTuiAgent: 'claude',
      agentCmdOverrides: { claude: command }
    })
  }, buildFakeAgentCommandOverride(claudeCommand))
  const sessionId = await createChatOnHost(page, worktreeId)
  const readTabId = () =>
    page.evaluate(
      ({ worktreeId, sessionId }) =>
        window.__store
          ?.getState()
          .unifiedTabsByWorktree[worktreeId]?.find((tab) => tab.entityId === sessionId)?.id,
      { worktreeId, sessionId }
    )
  await expect.poll(readTabId, { timeout: 30_000 }).toBeTruthy()
  await page.locator(`[data-testid="sortable-tab"][data-tab-id="${await readTabId()}"]`).click()
  const chat = page.locator('[data-native-chat-root="true"]')
  await chat.getByRole('textbox').click()
  return { reply: chat.getByText('Stub reply.') }
}

// The shared fixture skips when a system claude sits on the login PATH; the chat here launches
// the stub by its absolute path, and the E2E home is signed out, so a stray real claude spends nothing.
const test = base.extend<{ claudeStub: ClaudeStub }>({
  // oxlint-disable-next-line no-empty-pattern -- Playwright fixture callbacks require object destructuring here.
  claudeStub: async ({}, provideFixture) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'orca-e2e-shell-command-'))
    const command = path.join(dir, 'claude')
    const launchLog = path.join(dir, 'launches.jsonl')
    const script = path.join(
      process.cwd(),
      'tests',
      'e2e',
      'fixtures',
      'structured-claude-stub.cjs'
    )
    const quote = (value: string): string => `'${value.replaceAll("'", `'\\''`)}'`
    writeFileSync(
      command,
      `#!/bin/sh\nexec ${quote(process.execPath)} ${quote(script)} ${quote(launchLog)} "$@"\n`
    )
    chmodSync(command, 0o755)
    await provideFixture({ command, launchLog, inputLog: path.join(dir, 'launches-inputs.jsonl') })
    rmSync(dir, { recursive: true, force: true })
  },
  launchEnv: async ({ claudeStub }, provideFixture) => {
    await provideFixture({ PATH: claudeStubPath(claudeStub) })
  }
})

function partText(part: unknown): string {
  if (typeof part === 'string') {
    return part
  }
  return typeof part === 'object' &&
    part !== null &&
    'text' in part &&
    typeof part.text === 'string'
    ? part.text
    : ''
}

function sentTexts(inputLog: string): string[] {
  if (!existsSync(inputLog)) {
    return []
  }
  return readFileSync(inputLog, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const message: unknown = JSON.parse(line)
      const content =
        typeof message === 'object' && message !== null && 'content' in message
          ? message.content
          : undefined
      const parts: unknown[] = Array.isArray(content) ? content : [content]
      return parts.map(partText).join('\n')
    })
}

test.describe('native chat `!` shell commands', () => {
  test.skip(!SUPPORTED, 'the Claude stub wrapper is POSIX-only')

  test('runs on the host and starts a turn that carries the output', async ({
    orcaPage: page,
    claudeStub
  }) => {
    await openStubChat(page, claudeStub.command)
    const chat = page.locator('[data-native-chat-root="true"]')

    await page.keyboard.type('!echo orca-shell-e2e && pwd')
    await page.keyboard.press('Enter')
    await expect(chat.getByText('$ echo orca-shell-e2e && pwd')).toBeVisible({ timeout: 30_000 })
    await expect.poll(() => sentTexts(claudeStub.inputLog).length, { timeout: 30_000 }).toBe(1)
    const [carried] = sentTexts(claudeStub.inputLog)
    expect(carried).toContain('<orca-shell-commands>')
    expect(carried).toContain('$ echo orca-shell-e2e && pwd\norca-shell-e2e')
    expect(carried.trimEnd().endsWith('!echo orca-shell-e2e && pwd')).toBe(true)
  })

  test('with turns off, runs on the host, then rides with the next message once', async ({
    orcaPage: page,
    claudeStub
  }) => {
    await waitForSessionReady(page)
    await page.evaluate(async () => {
      await window.__store!.getState().updateSettings({ nativeChatShellCommandStartsTurn: false })
    })
    const { reply } = await openStubChat(page, claudeStub.command)
    const chat = page.locator('[data-native-chat-root="true"]')
    // The window follows the machine's language.
    const send = chat.getByRole('button', { name: /^(Send|보내기)$/ })

    await page.keyboard.type('!echo orca-shell-e2e && pwd')
    await page.keyboard.press('Enter')
    await expect(chat.getByText('$ echo orca-shell-e2e && pwd')).toBeVisible({ timeout: 30_000 })
    await expect(chat.getByText('orca-shell-e2e', { exact: false }).first()).toBeVisible()
    // No turn: the agent was sent nothing.
    expect(sentTexts(claudeStub.inputLog)).toEqual([])

    await page.keyboard.type('what did it print?')
    await send.click()
    await expect(reply).toBeVisible({ timeout: 30_000 })
    await expect.poll(() => sentTexts(claudeStub.inputLog).length).toBe(1)
    const [carried] = sentTexts(claudeStub.inputLog)
    expect(carried).toContain('<orca-shell-commands>')
    expect(carried).toContain('$ echo orca-shell-e2e && pwd\norca-shell-e2e')
    expect(carried.trimEnd().endsWith('what did it print?')).toBe(true)
    // The person's own bubble keeps only their words.
    await expect(chat.getByText('<orca-shell-commands>', { exact: false })).toHaveCount(0)

    await page.keyboard.type('and now?')
    await send.click()
    await expect.poll(() => sentTexts(claudeStub.inputLog).length, { timeout: 30_000 }).toBe(2)
    expect(sentTexts(claudeStub.inputLog)[1]).not.toContain('orca-shell-commands')
  })
})
