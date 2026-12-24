import { randomUUID } from 'node:crypto'
import { chmod, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

export type WrapperPaths = { script: string; inner: string }

// Serialized so a quick uninstall/reinstall never lets an older removal land after a newer write.
let queue: Promise<void> = Promise.resolve()

function enqueue(work: () => Promise<void>): void {
  queue = queue.then(work).catch((error: unknown) => {
    console.warn('[model-badge] Could not update the statusline wrapper files:', error)
  })
}

/** Resolves once every queued wrapper file change has landed. */
export function settleModelBadgeWrapperFilesForTests(): Promise<void> {
  return queue
}

async function publish(path: string, contents: string, mode: number): Promise<void> {
  try {
    if ((await readFile(path, 'utf8')) === contents) {
      return
    }
  } catch {
    // Missing or unreadable: write it.
  }
  const tmpPath = `${path}.${process.pid}.${randomUUID()}.tmp`
  try {
    await writeFile(tmpPath, contents, { mode })
    await chmod(tmpPath, mode)
    await rename(tmpPath, path)
  } finally {
    await rm(tmpPath, { force: true }).catch(() => {})
  }
}

// Inner first: the settings command runs the script only once it exists, and the script needs the inner.
export function writeModelBadgeWrapperFiles(
  paths: WrapperPaths,
  script: string,
  inner: string
): void {
  enqueue(async () => {
    await mkdir(dirname(paths.script), { recursive: true })
    await publish(paths.inner, inner, 0o600)
    await publish(paths.script, script, 0o755)
  })
}

export function removeModelBadgeWrapperFiles(paths: WrapperPaths): void {
  enqueue(async () => {
    await rm(paths.script, { force: true })
    await rm(paths.inner, { force: true })
  })
}
