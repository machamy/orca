import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  app: {
    getPath: () => '/tmp/userData'
  }
}))

import { ClaudeHookService } from '../hook-service'

const USER_STATUS_LINE = { type: 'command', command: '/usr/local/bin/my-statusline' }

describe('Claude statusLine model badge (fork)', () => {
  let tmpHome: string
  let settingsPath: string

  beforeEach(() => {
    tmpHome = mkdtempSync(join(tmpdir(), 'orca-claude-statusline-fork-'))
    settingsPath = join(tmpHome, '.claude', 'settings.json')
    vi.stubEnv('HOME', tmpHome)
    vi.stubEnv('USERPROFILE', tmpHome)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    rmSync(tmpHome, { recursive: true, force: true })
  })

  const readSettings = () => JSON.parse(readFileSync(settingsPath, 'utf-8'))

  it.skipIf(process.platform === 'win32')(
    'wraps a user statusLine with the model badge and restores it on remove',
    async () => {
      mkdirSync(join(tmpHome, '.claude'), { recursive: true })
      writeFileSync(settingsPath, JSON.stringify({ statusLine: USER_STATUS_LINE }))
      await new ClaudeHookService().install({ claudeVersion: '2.1.261' })
      const wrapper = '"${HOME-}/.orca/agent-hooks/claude-model-badge-statusline.sh"'
      expect(readSettings().statusLine).toEqual({
        type: 'command',
        command: `if [ -r ${wrapper} ]; then exec /bin/sh ${wrapper}; fi; /usr/local/bin/my-statusline`
      })
      new ClaudeHookService().remove()
      expect(readSettings().statusLine).toEqual(USER_STATUS_LINE)
    }
  )
})
