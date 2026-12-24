import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'

export const EDITS_BASELINE_PATH = 'config/fork-upstream-edits-baseline.txt'
const UPSTREAM_COMMIT = /^# upstream ([0-9a-f]{40})$/m

export function git(root, args) {
  return execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe']
  })
}

/** Also true for the side being merged, so the ledger can be refreshed before the merge is committed. */
function isInHistory(root, commit) {
  return ['HEAD', 'MERGE_HEAD'].some((tip) => {
    try {
      git(root, ['merge-base', '--is-ancestor', commit, tip])
      return true
    } catch {
      return false
    }
  })
}

/** The upstream commit this tree last merged; both fork checks compare against it. */
export function readUpstreamCommit(root) {
  const commit = UPSTREAM_COMMIT.exec(
    readFileSync(path.join(root, EDITS_BASELINE_PATH), 'utf8')
  )?.[1]
  if (!commit) {
    throw new Error(`${EDITS_BASELINE_PATH} has no "# upstream <commit>" line.`)
  }
  if (!isInHistory(root, commit)) {
    throw new Error(`Upstream commit ${commit} is not in this history. A shallow clone lacks it.`)
  }
  return commit
}

/** Tracked files upstream does not have. */
export function listForkFiles(root, upstreamCommit) {
  return git(root, ['diff', '--no-renames', '--diff-filter=A', '--name-only', '-z', upstreamCommit])
    .split('\0')
    .filter(Boolean)
}
