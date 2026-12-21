import { LOCAL_EXECUTION_HOST_ID } from '../../../../../../shared/execution-host/execution-host'
import type { DetectedWorktreeListResult, Worktree } from '../../../../../../shared/worktree/types'
import type { DirectSshAuthority } from '../../../../../../shared/remote-runtime/ssh/ssh-types'
import { isAdmissibleDirectSshAuthority } from '../../../../../../shared/remote-runtime/ssh/ssh-retained-payload-admission'
import type {
  HostQualifiedDetectedWorktreeResult,
  ListDetectedWorktreesArgs
} from '../../../../../../shared/worktree/catalog/detected-worktree-provider-contract'

export function makeDetectedResult(
  repoId: string,
  worktrees: Worktree[],
  overrides: Partial<DetectedWorktreeListResult> = {}
): DetectedWorktreeListResult {
  return {
    repoId,
    authoritative: true,
    source: 'git',
    ...overrides,
    worktrees: worktrees.map((worktree) => ({
      ...worktree,
      ownership: 'orca-managed' as const,
      selectedCheckout: false,
      visible: true
    }))
  }
}

function admitTestSshAuthority(authority: {
  targetId: string
  providerEpoch: string
  connectionGeneration: number
}): DirectSshAuthority {
  if (!isAdmissibleDirectSshAuthority(authority)) {
    throw new Error('Invalid test SSH authority')
  }
  return authority
}

export const TEST_SSH_AUTHORITY = admitTestSshAuthority({
  targetId: 'ssh-1',
  providerEpoch: 'provider-ssh-1',
  connectionGeneration: 1
})

export function qualifyDetectedResult(
  args: ListDetectedWorktreesArgs,
  result: DetectedWorktreeListResult
): HostQualifiedDetectedWorktreeResult {
  return {
    status: result.authoritative ? 'complete' : 'non-authoritative',
    providerRequestId: args.providerRequestId,
    repoId: args.repoId,
    authority:
      args.executionHostId === LOCAL_EXECUTION_HOST_ID
        ? { kind: 'local', executionHostId: LOCAL_EXECUTION_HOST_ID }
        : {
            kind: 'direct-ssh',
            executionHostId: args.executionHostId,
            ...args.expectedAuthority
          },
    result
  }
}
