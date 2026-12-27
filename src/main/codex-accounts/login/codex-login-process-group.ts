import type { ChildProcess } from 'node:child_process'
import { createPosixGroupTermination } from '@orca/process-host/posix-group-termination'
import type { LaunchedProcess } from '@orca/process-host/process-spec'
import { signalProcessTree } from '@orca/process-host/process-tree-termination'
import { onHostShutdown } from '../../host/host-shutdown-state'

const FIRST_END_CHECK_MS = 50

/**
 * Fork: owns the process group of a Codex CLI started `detached` for a sign-in. When Orca quits, the
 * whole group is killed at once, also one that was asked to stop and still has a process left.
 * So is what a CLI that failed by itself leaves behind; after a success, the rest may go on.
 */
export function ownCodexLoginGroup(
  child: ChildProcess
): NonNullable<LaunchedProcess['ownedGroup']> {
  const listeners: (() => void)[] = []
  let released = false
  let stopping = false
  let endCheck: ReturnType<typeof setTimeout> | undefined
  const release = (): void => {
    released = true
    clearTimeout(endCheck)
    forgetQuit()
  }
  const group = createPosixGroupTermination(child, () => {
    release()
    listeners.forEach((listener) => listener())
  })
  const forgetQuit = onHostShutdown(() => void signalProcessTree(child, 'SIGKILL'))
  // The CLI can be gone before its children; once they are too, their group number is anyone's.
  const checkEnded = (afterMs: number): void => {
    endCheck = setTimeout(() => {
      group.close()
      if (!released) {
        checkEnded(afterMs * 2)
      }
    }, afterMs)
    endCheck.unref()
  }
  if (process.platform === 'win32') {
    return {
      stop: () => signalProcessTree(child).finally(forgetQuit),
      close: forgetQuit,
      onTerminated: () => {}
    }
  }
  const stop = (): Promise<boolean> => {
    stopping = true
    const stopped = group.stop()
    if (!released && !endCheck) {
      checkEnded(FIRST_END_CHECK_MS)
    }
    void stopped.then(release)
    return stopped
  }
  child.once('exit', (code) => {
    if (code !== 0 && !stopping) {
      void signalProcessTree(child, 'SIGKILL')
      void stop()
    }
  })
  return {
    stop,
    close: group.close,
    onTerminated: (listener) => void listeners.push(listener)
  }
}
