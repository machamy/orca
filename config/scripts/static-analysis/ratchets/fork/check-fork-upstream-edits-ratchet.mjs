import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'
import {
  diffCounts,
  parseCountBaseline,
  parseCountNotes,
  runCountRatchet
} from '../../ratchet-baseline/ratchet-baseline.mjs'
import { EDITS_BASELINE_PATH, git, readUpstreamCommit } from './fork-upstream-base.mjs'

const COMMAND =
  'node config/scripts/static-analysis/ratchets/fork/check-fork-upstream-edits-ratchet.mjs'
// One line to import the fork's code and one to call it.
const PLACES_WITHOUT_REASON = 2

function header(upstreamCommit) {
  return [
    '# Places the fork changes in upstream files: groups of changed lines per file. Each can conflict at a merge.',
    '# Every count must match. More: put the code in a fork file and connect it with one line.',
    `# Fewer: a merge may have dropped a fork line. Put it back, or accept it with ${COMMAND} --prune`,
    `# A row over ${PLACES_WITHOUT_REASON} says after "#" why it cannot be smaller. After a merge: ${COMMAND} --upstream <commit>`,
    `# upstream ${upstreamCommit}`
  ]
}

/** Changed places per file in `git diff -U0` output; one without lines (binary, deleted, mode) counts once. */
export function countEditedPlaces(diff) {
  const places = new Map()
  let file = null
  for (const line of diff.split('\n')) {
    const start = /^diff --git a\/.+ b\/(.+)$/.exec(line)
    if (start) {
      file = start[1]
      places.set(file, 0)
    } else if (file && line.startsWith('@@ ')) {
      places.set(file, places.get(file) + 1)
    }
  }
  return new Map([...places].map(([name, count]) => [name, count || 1]))
}

export function collectUpstreamEdits(root) {
  return countEditedPlaces(
    git(root, [
      '-c',
      'core.quotePath=false',
      'diff',
      '--no-ext-diff',
      '--no-renames',
      '--diff-filter=a',
      '-U0',
      readUpstreamCommit(root)
    ])
  )
}

export function rowsWithoutReason(text) {
  const notes = parseCountNotes(text)
  return [...parseCountBaseline(text)]
    .filter(([file, count]) => count > PLACES_WITHOUT_REASON && !notes.has(file))
    .map(([file]) => file)
}

function recordUpstreamCommit(root, revision) {
  const commit = git(root, ['rev-parse', '--verify', `${revision}^{commit}`]).trim()
  const file = path.join(root, EDITS_BASELINE_PATH)
  writeFileSync(
    file,
    readFileSync(file, 'utf8').replace(/^# upstream .+$/m, () => `# upstream ${commit}`)
  )
}

export function main(root = process.cwd(), arg = undefined, revision = undefined) {
  if (arg === '--upstream') {
    recordUpstreamCommit(root, revision)
    return main(root)
  }
  const edits = collectUpstreamEdits(root)
  const status = runCountRatchet(
    {
      name: 'fork-upstream-edits',
      baselinePath: EDITS_BASELINE_PATH,
      header: header(readUpstreamCommit(root)),
      collect: () => edits,
      unit: 'edited place(s)',
      pruneCommand: `${COMMAND} --prune`,
      fix: [
        'Move the change into a fork file: subclass, wrap or spread it, and leave one line here.',
        `If upstream leaves no other way, raise the row in ${EDITS_BASELINE_PATH} and say why after "#".`
      ]
    },
    root,
    arg
  )
  const ledger = readFileSync(path.join(root, EDITS_BASELINE_PATH), 'utf8')
  const lost = diffCounts(edits, parseCountBaseline(ledger)).shrunk
  for (const { file, now, allowed } of lost) {
    console.error(`${file}: ${now} edited place(s) left of ${allowed}. See the head of the ledger.`)
  }
  const unexplained = rowsWithoutReason(ledger)
  for (const file of unexplained) {
    console.error(`${file}: more than ${PLACES_WITHOUT_REASON} edited places and no reason.`)
  }
  return status || (lost.length + unexplained.length > 0 ? 1 : 0)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main(process.cwd(), process.argv[2], process.argv[3]))
}
