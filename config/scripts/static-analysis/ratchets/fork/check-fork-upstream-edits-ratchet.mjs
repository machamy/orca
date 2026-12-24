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
    '# Lines the fork changes in upstream files, added and removed together. Each can conflict at a merge.',
    '# Every count must match. More: put the code in a fork file and connect it with one line.',
    `# Fewer: a merge may have dropped a fork line. Put it back, or accept it with ${COMMAND} --prune`,
    `# A file changed in more than ${PLACES_WITHOUT_REASON} places says after "#" why it cannot be fewer. After a merge: ${COMMAND} --upstream <commit>`,
    `# upstream ${upstreamCommit}`
  ]
}

/** Per file in `git diff -U0` output; a change without lines (binary, mode) counts as one. */
export function countUpstreamEdits(diff) {
  const edits = new Map()
  let edit = null
  for (const line of diff.split('\n')) {
    const file = /^diff --git a\/.+ b\/(.+)$/.exec(line)?.[1]
    const place = /^@@ -\d+(?:,(\d+))? \+\d+(?:,(\d+))? @@/.exec(line)
    if (file) {
      edit = { places: 0, lines: 0 }
      edits.set(file, edit)
    } else if (edit && place) {
      edit.places += 1
      edit.lines += Number(place[1] ?? 1) + Number(place[2] ?? 1)
    }
  }
  return new Map(
    [...edits].map(([file, { places, lines }]) => [
      file,
      { places: Math.max(places, 1), lines: Math.max(lines, 1) }
    ])
  )
}

export function collectUpstreamEdits(root) {
  return countUpstreamEdits(
    git(root, [
      '-c',
      'core.quotePath=false',
      'diff',
      '--no-ext-diff',
      '--no-renames',
      '--diff-algorithm=myers',
      '--diff-filter=a',
      '-U0',
      readUpstreamCommit(root)
    ])
  )
}

function recordUpstreamCommit(root, revision) {
  const commit = git(root, ['rev-parse', '--verify', `${revision}^{commit}`]).trim()
  const file = path.join(root, EDITS_BASELINE_PATH)
  writeFileSync(
    file,
    readFileSync(file, 'utf8').replace(/^# upstream .+$/m, () => `# upstream ${commit}`)
  )
}

function readLedger(root) {
  return readFileSync(path.join(root, EDITS_BASELINE_PATH), 'utf8')
}

// Before the shared check, whose advice for fewer lines is to accept them.
function reportLostEdits(root, lines) {
  const lost = diffCounts(lines, parseCountBaseline(readLedger(root))).shrunk
  for (const { file, now, allowed } of lost) {
    console.error(`${file}: ${now} of ${allowed} changed line(s) left.`)
  }
  if (lost.length > 0) {
    console.error(
      `A merge may have dropped them. Put them back; ${COMMAND} --prune accepts the loss or a renamed file.`
    )
  }
  return lost.length > 0
}

export function main(root = process.cwd(), arg = undefined, revision = undefined) {
  if (arg === '--upstream') {
    recordUpstreamCommit(root, revision)
    return main(root)
  }
  const edits = collectUpstreamEdits(root)
  const lines = new Map([...edits].map(([file, edit]) => [file, edit.lines]))
  if (arg !== '--prune' && reportLostEdits(root, lines)) {
    return 1
  }
  const status = runCountRatchet(
    {
      name: 'fork-upstream-edits',
      baselinePath: EDITS_BASELINE_PATH,
      header: header(readUpstreamCommit(root)),
      collect: () => lines,
      unit: 'changed line(s)',
      pruneCommand: `${COMMAND} --prune`,
      fix: [
        'Move the change into a fork file: subclass, wrap or spread it, and leave one line here.',
        `If upstream leaves no other way, raise the row in ${EDITS_BASELINE_PATH} and say why after "#".`
      ]
    },
    root,
    arg
  )
  const reasons = parseCountNotes(readLedger(root))
  const unexplained = [...edits].filter(
    ([file, { places }]) => places > PLACES_WITHOUT_REASON && !reasons.has(file)
  )
  for (const [file, { places }] of unexplained) {
    console.error(`${file}: changed in ${places} places, and the ledger gives no reason.`)
  }
  return status || (unexplained.length > 0 ? 1 : 0)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main(process.cwd(), process.argv[2], process.argv[3]))
}
