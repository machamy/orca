import { access, readdir } from 'node:fs/promises'

export function unityPathExists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false
  )
}

export function unityDirectoryHasEntries(path: string): Promise<boolean> {
  return readdir(path).then(
    (entries) => entries.length > 0,
    () => false
  )
}
