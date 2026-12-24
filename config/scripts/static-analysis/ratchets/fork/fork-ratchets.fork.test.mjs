import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { findBrokenForkConnections } from './check-fork-connections-ratchet.mjs'
import {
  collectUpstreamEdits,
  main as checkUpstreamEdits
} from './check-fork-upstream-edits-ratchet.mjs'
import { EDITS_BASELINE_PATH } from './fork-upstream-base.mjs'

const REPO = path.resolve(import.meta.dirname, '../../../../..')
const UPSTREAM_FILES = {
  'package.json': '{}\n',
  'src/main/index.ts': "import { start } from './app'\n\nstart()\n\nexport const ready = true\n",
  'src/main/app.ts': 'export function start() {}\n'
}
const CONNECTED = {
  'src/main/index.ts':
    "import { start } from './app'\nimport { startFork } from './fork'\n\nstart()\nstartFork()\n\nexport const ready = true\n",
  'src/main/fork.ts':
    "import { greet } from './fork-greeting'\n\nexport function startFork() {\n  greet()\n}\n",
  'src/main/fork-greeting.ts': 'export function greet() {}\n'
}

let root
let upstream

function git(...args) {
  return execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
    cwd: root,
    encoding: 'utf8'
  }).trim()
}

function commit(files) {
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    writeFileSync(path.join(root, file), text)
  }
  git('add', '-A')
  git('commit', '-qm', 'files')
  return git('rev-parse', 'HEAD')
}

function baseline(...rows) {
  return { [EDITS_BASELINE_PATH]: [`# upstream ${upstream}`, ...rows, ''].join('\n') }
}

describe('the fork stays connected to upstream by few lines', () => {
  it('holds for this repository', () => {
    expect(findBrokenForkConnections(REPO)).toEqual([])
    expect(checkUpstreamEdits(REPO)).toBe(0)
  })
})

describe('fork ratchets', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(console, 'log').mockImplementation(() => {})
    root = mkdtempSync(path.join(tmpdir(), 'orca-fork-ratchets-'))
    git('init', '-q')
    upstream = commit(UPSTREAM_FILES)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    rmSync(root, { recursive: true, force: true })
  })

  it('counts the changed lines of an upstream file and none of a fork file', () => {
    commit({ ...CONNECTED, ...baseline('2 src/main/index.ts') })

    expect([...collectUpstreamEdits(root)]).toEqual([
      ['src/main/index.ts', { places: 2, lines: 2 }]
    ])
    expect(checkUpstreamEdits(root)).toBe(0)
  })

  it('refuses a new changed line', () => {
    commit({ ...CONNECTED, ...baseline('1 src/main/index.ts') })

    expect(checkUpstreamEdits(root)).toBe(1)
  })

  it('notices one lost line between two that stay', () => {
    const call = '\nstartFork()\nstartFork.log()\n'
    const index = CONNECTED['src/main/index.ts'].replace('\nstartFork()\n', call)
    commit({ ...CONNECTED, 'src/main/index.ts': index, ...baseline('3 src/main/index.ts') })
    expect(checkUpstreamEdits(root)).toBe(0)

    commit({ 'src/main/index.ts': CONNECTED['src/main/index.ts'] })
    expect(checkUpstreamEdits(root)).toBe(1)
  })

  it('refuses a lost changed line until someone accepts it', () => {
    commit({ ...CONNECTED, ...baseline('2 src/main/app.ts', '2 src/main/index.ts') })
    expect(checkUpstreamEdits(root)).toBe(1)
    expect(vi.mocked(console.error).mock.lastCall?.[0]).toContain('Put them back')

    expect(checkUpstreamEdits(root, '--prune')).toBe(0)
    expect(checkUpstreamEdits(root)).toBe(0)
  })

  it('takes the new upstream commit before the merge is committed', () => {
    const fork = commit({ ...CONNECTED, ...baseline('2 src/main/index.ts') })
    git('checkout', '-q', '--detach', upstream)
    const newer = commit({ 'src/main/app.ts': 'export function start(): void {}\n' })
    git('checkout', '-q', '--detach', fork)
    git('merge', '-q', '--no-commit', '--no-ff', newer)

    expect(checkUpstreamEdits(root, '--upstream', newer)).toBe(0)
  })

  it('asks why a file is changed in more than two places', () => {
    const index = CONNECTED['src/main/index.ts'].replace('ready = true', 'ready = false')
    const files = { ...CONNECTED, 'src/main/index.ts': index }
    commit({ ...files, ...baseline('4 src/main/index.ts') })
    expect(checkUpstreamEdits(root)).toBe(1)

    commit(baseline('4 src/main/index.ts # nothing else runs last'))
    expect(checkUpstreamEdits(root)).toBe(0)
  })

  it('names a fork file whose only connection a merge dropped', () => {
    commit({ ...CONNECTED, ...baseline('2 src/main/index.ts') })
    expect(findBrokenForkConnections(root)).toEqual([])

    commit({ 'src/main/index.ts': UPSTREAM_FILES['src/main/index.ts'] })
    expect(findBrokenForkConnections(root)).toEqual([
      "src/main/fork-greeting.ts: upstream's code no longer reaches this file",
      "src/main/fork.ts: upstream's code no longer reaches this file"
    ])
  })

  it('names an export whose call was dropped while its import path stayed in use', () => {
    commit({
      ...CONNECTED,
      ...baseline('2 src/main/index.ts'),
      'src/main/fork-greeting.ts': 'export function greet() {}\n\nexport function wave() {}\n'
    })

    expect(findBrokenForkConnections(root)).toEqual([
      'src/main/fork-greeting.ts: nothing calls wave'
    ])
  })

  it('follows a config that a fork build script names by its path', () => {
    commit({
      ...baseline(),
      'package.json': '{ "scripts": { "build": "node config/scripts/build-fork.mjs" } }\n',
      'config/scripts/build-fork.mjs': "const CONFIG = 'config/fork-package.config.cjs'\n",
      'config/fork-package.config.cjs': 'module.exports = {}\n'
    })

    expect(findBrokenForkConnections(root)).toEqual([])
  })

  it('names a fork test that `pnpm test:fork` would not run', () => {
    commit({
      ...baseline(),
      'package.json': '{ "scripts": { "test:fork": "node config/fork-contract-tests.mjs" } }\n',
      'config/fork-contract-tests.mjs': "const TESTS = ['src/a.fork.test.ts']\nrun(TESTS)\n",
      'src/a.fork.test.ts': '',
      'src/b.fork.test.ts': ''
    })

    expect(findBrokenForkConnections(root)).toEqual([
      'src/b.fork.test.ts: missing from config/fork-contract-tests.mjs'
    ])
  })

  it('names a test helper whose last test is gone', () => {
    const helper = { 'src/main/greeting.test-fixture.ts': 'export const GREETING = "hi"\n' }
    const test = "import { GREETING } from './greeting.test-fixture'\n"
    commit({ ...helper, ...baseline(), 'src/main/greeting.test.ts': test })
    expect(findBrokenForkConnections(root)).toEqual([])

    commit({ 'src/main/greeting.test.ts': '' })
    expect(findBrokenForkConnections(root)).toEqual([
      'src/main/greeting.test-fixture.ts: no test uses this helper'
    ])
  })

  it('names a fork text whose key upstream took', () => {
    commit({
      ...baseline(),
      'src/renderer/src/i18n/fork-ko.json': '{\n  "a.b": "가",\n  "a.c": "나"\n}\n',
      'src/renderer/src/i18n/locales/en.json': '{ "a": { "b": "B" } }\n'
    })

    expect(findBrokenForkConnections(root)).toEqual([
      'src/renderer/src/i18n/fork-ko.json: upstream now has its own text at a.b'
    ])
  })

  it('names a mocked module that upstream moved away', () => {
    commit({
      ...CONNECTED,
      ...baseline('2 src/main/index.ts'),
      'src/main/fork.fork.test.ts':
        "vi.mock('./app')\nvi.mock('./moved-away')\nvi.mock('electron')\n"
    })

    expect(findBrokenForkConnections(root)).toEqual([
      'src/main/fork.fork.test.ts: replaces ./moved-away, which does not exist'
    ])
  })
})
