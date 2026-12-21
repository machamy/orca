import { access } from 'node:fs/promises'

export function unityPathExists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false
  )
}
