import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getModelBadgeWrapperScript } from '../../claude/hooks/statusline-model-badge-wrapper'
import type { ClaudeStatusLineModelReport } from '../../../shared/claude-statusline-model-badge'
import { AgentHookServer } from './agent-hook-server'
import { setClaudeStatusLineModelListener } from './server-claude-model-badge-route'

const PANE_KEY = 'tab-1:11111111-1111-4111-8111-111111111111'
const PAYLOAD = JSON.stringify({
  session_id: 's',
  model: { id: 'claude-opus-5', display_name: 'Opus 5' },
  effort: { level: 'xhigh' }
})

let root: string
let server: AgentHookServer
let reports: ClaudeStatusLineModelReport[]

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'orca-model-badge-route-'))
  server = new AgentHookServer()
  reports = []
  setClaudeStatusLineModelListener((report) => reports.push(report))
})

afterEach(() => {
  setClaudeStatusLineModelListener(null)
  server.stop()
  rmSync(root, { recursive: true, force: true })
})

function runWrapper(): Promise<void> {
  const script = join(root, 'wrapper.sh')
  writeFileSync(script, getModelBadgeWrapperScript(join(root, 'no-inner-command')))
  return new Promise((resolve, reject) => {
    const child = spawn('/bin/sh', [script], {
      env: {
        PATH: process.env.PATH,
        TMPDIR: root,
        ORCA_PANE_KEY: PANE_KEY,
        ...server.buildPtyEnv()
      },
      stdio: ['pipe', 'ignore', 'ignore']
    })
    child.on('error', reject)
    child.on('close', () => resolve())
    child.stdin.end(PAYLOAD)
  })
}

describe.skipIf(process.platform === 'win32')('model badge posts to the real hook server', () => {
  it('reach the badge listener', async () => {
    await server.start({ env: 'production', userDataPath: join(root, 'orca') })
    await runWrapper()
    await vi.waitFor(() => expect(reports).toHaveLength(1), { timeout: 10_000 })
    expect(reports[0]).toEqual({ paneKey: PANE_KEY, model: 'Opus 5', effort: 'xhigh' })
  })

  it('are dropped while Claude hooks are turned off', async () => {
    const allowLocalHook = vi.fn(() => false)
    await server.start({ env: 'production', userDataPath: join(root, 'orca'), allowLocalHook })
    await runWrapper()
    await vi.waitFor(() => expect(allowLocalHook).toHaveBeenCalled(), { timeout: 10_000 })
    expect(reports).toEqual([])
  })
})
