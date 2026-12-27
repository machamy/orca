import { randomUUID } from 'node:crypto'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { renameFileWithWindowsRetryAsync } from '#shared/file-write/windows-retry-file-operations'
import { replaceCodexAuth } from '../../codex/structured/launch/codex-auth-epoch'

/** The bytes of a home's auth.json; null when it has none. */
export type SavedCodexLogin = Buffer | null

export async function readSavedCodexLogin(home: string): Promise<SavedCodexLogin> {
  try {
    return await readFile(join(home, 'auth.json'))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null
    }
    throw error
  }
}

/** Puts `login` back as the home's auth.json. Returns whether the file had changed. */
export async function restoreSavedCodexLogin(
  home: string,
  login: SavedCodexLogin
): Promise<boolean> {
  const current = await readSavedCodexLogin(home)
  if (current === login || (current && login && current.equals(login))) {
    return false
  }
  await replaceCodexAuth(home, () => writeSavedCodexLogin(join(home, 'auth.json'), login))
  return true
}

async function writeSavedCodexLogin(path: string, login: SavedCodexLogin): Promise<void> {
  if (!login) {
    await rm(path, { force: true })
    return
  }
  const partial = `${path}.${randomUUID()}.tmp`
  try {
    await writeFile(partial, login, { mode: 0o600 })
    await renameFileWithWindowsRetryAsync(partial, path)
  } catch (error) {
    await rm(partial, { force: true })
    throw error
  }
}
