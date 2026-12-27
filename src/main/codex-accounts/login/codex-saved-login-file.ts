import { randomUUID } from 'node:crypto'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { hasErrorCode } from '#shared/errors/errno-code'
import { renameFileWithWindowsRetryAsync } from '#shared/file-write/windows-retry-file-operations'

/** What a home's auth.json held; null when it had none. */
type SavedCodexLogin = string | null
export type AppliedCodexLogin = { before: SavedCodexLogin; wrote: string }

export async function readSavedCodexLogin(home: string): Promise<SavedCodexLogin> {
  try {
    return await readFile(join(home, 'auth.json'), 'utf8')
  } catch (error) {
    if (hasErrorCode(error, 'ENOENT')) {
      return null
    }
    throw error
  }
}

/** Saves `login` as the home's auth.json; `record` gets what `undoCodexLogin` needs just before it lands. */
export async function applyCodexLogin(
  home: string,
  login: string,
  record: (applied: AppliedCodexLogin) => void
): Promise<void> {
  await replaceSavedLogin(home, login, async () => {
    record({ before: await readSavedCodexLogin(home), wrote: login })
    return true
  })
}

/** Puts the earlier login back, unless another writer has changed the file since (`overtaken`). */
export async function undoCodexLogin(
  home: string,
  { before, wrote }: AppliedCodexLogin
): Promise<'unchanged' | 'restored' | 'overtaken'> {
  if ((await readSavedCodexLogin(home)) === before) {
    return 'unchanged'
  }
  const isOurs = async (): Promise<boolean> => (await readSavedCodexLogin(home)) === wrote
  if (before !== null) {
    return (await replaceSavedLogin(home, before, isOurs)) ? 'restored' : 'overtaken'
  }
  if (!(await isOurs())) {
    return 'overtaken'
  }
  await rm(join(home, 'auth.json'), { force: true })
  return 'restored'
}

/** Checks `isCurrent` right before the new file takes the name, and leaves the old one when it fails. */
async function replaceSavedLogin(
  home: string,
  login: string,
  isCurrent: () => Promise<boolean>
): Promise<boolean> {
  const path = join(home, 'auth.json')
  const partial = `${path}.${randomUUID()}.tmp`
  try {
    await writeFile(partial, login, { mode: 0o600 })
    return await renameFileWithWindowsRetryAsync(partial, path, isCurrent)
  } finally {
    await rm(partial, { force: true })
  }
}
