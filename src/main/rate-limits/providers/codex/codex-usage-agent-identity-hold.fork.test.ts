import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import {
  codexProbeKey,
  heldCodexProbeReplay,
  runGuardedCodexProbe
} from './codex-usage-retry-guard'

const home = mkdtempSync(join(tmpdir(), 'codex-agent-identity-'))
afterEach(() => rmSync(home, { recursive: true, force: true }))

it('lets usage checks run again once an agent identity token is replaced', async () => {
  const keyFor = (agentIdentity: unknown): Promise<string> => {
    writeFileSync(
      join(home, 'auth.json'),
      JSON.stringify({ auth_mode: 'agentIdentity', agent_identity: agentIdentity })
    )
    return codexProbeKey({ codexHomePath: home })
  }
  const log = vi.spyOn(console, 'warn')
  const old = await keyFor('old-header.old-payload.old-signature')
  await runGuardedCodexProbe(old, undefined, async (onContact) => {
    onContact('refused')
    return {
      provider: 'codex',
      session: null,
      weekly: null,
      updatedAt: 1,
      error: 'x',
      status: 'error'
    }
  })
  expect(heldCodexProbeReplay(old, undefined)).toMatchObject({ updatedAt: 1 })

  const replaced = await keyFor('new-header.new-payload.new-signature')
  expect(heldCodexProbeReplay(replaced, undefined)).toBeUndefined()
  expect(`${old}${replaced}${JSON.stringify(log.mock.calls)}`).not.toContain('payload')

  // Codex rewrites the task beside the key while it runs; that is the same login.
  const record = (task: string) => ({
    agent_runtime_id: 'r',
    agent_private_key: 'k',
    task_id: task
  })
  expect(await keyFor(record('1'))).toBe(await keyFor(record('2')))
})
