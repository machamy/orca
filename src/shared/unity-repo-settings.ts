import type { Repo } from './repository/repo-types'

/** How a sidebar row echoes its Unity colour: a left stripe, a whole-row tint, or a chip on the right. */
export type UnitySidebarTintMode = 'off' | 'bar' | 'wash' | 'chip'

const UNITY_SIDEBAR_TINT_MODES: readonly UnitySidebarTintMode[] = ['off', 'bar', 'wash', 'chip']

function isUnitySidebarTintMode(value: unknown): value is UnitySidebarTintMode {
  return UNITY_SIDEBAR_TINT_MODES.some((mode) => mode === value)
}

/** Reads the persisted setting, including records written when it was a show/hide boolean. */
export function resolveUnitySidebarTintMode(value: unknown): UnitySidebarTintMode {
  if (typeof value === 'boolean') {
    return value ? 'bar' : 'off'
  }
  return isUnitySidebarTintMode(value) ? value : 'bar'
}

/** Per-project Unity choices, stored on the project's own record. */
export type UnityRepoSettings = {
  /** Copy the default checkout's Library into every new worktree; undefined means not decided yet. */
  unityAutoSeedCache?: boolean
  /** A distinct Unity toolbar colour per worktree; only an explicit false turns it off. */
  unityWorktreeTint?: boolean
  /** Read through `resolveUnitySidebarTintMode`: older records hold a boolean. */
  unityTintInSidebar?: UnitySidebarTintMode
  /** Manual colours by worktree folder name: `#rrggbb`, or the opt-out value `isUnityTintOptOut` tests. */
  unityTintOverrides?: Record<string, string>
}

export type UnityRepo = Repo & UnityRepoSettings
