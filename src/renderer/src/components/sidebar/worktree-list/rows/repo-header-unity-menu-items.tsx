import React from 'react'
import { Palette } from 'lucide-react'
import {
  DropdownMenuCheckboxItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger
} from '@/components/ui/dropdown-menu'
import type { ForkTextKey } from '@/i18n/fork-translate'
import { useForkTranslate } from '@/i18n/use-fork-translate'
import { isLocallyRunnableUnityRepo } from '../../../../../../shared/unity-repo-eligibility'
import {
  resolveUnitySidebarTintMode,
  type UnityRepo,
  type UnitySidebarTintMode
} from '../../../../../../shared/unity-repo-settings'
import { setUnityTintSidebarPreview } from '../../unity-session-state'
import { updateUnityRepoSettings } from '../../update-unity-repo-settings'

/** Fork: the project menu's Unity settings, gated on the same predicate the
 *  tint hook and the worktree menu use so no option goes unhonoured. */
export function RepoHeaderUnityMenuItems({ repo }: { repo: UnityRepo }): React.JSX.Element | null {
  if (!isLocallyRunnableUnityRepo(repo)) {
    return null
  }
  return (
    <>
      <UnityAutoSeedToggleItem repo={repo} />
      <UnityTintToggleItem repo={repo} />
      <UnityTintInSidebarModeItem repo={repo} />
    </>
  )
}

/** Fork: a generated (gitignored) editor script paints each worktree's colour
 *  chip into Unity's main toolbar, so two open editors are told apart at a glance.
 *  Applied on the next seed or Orca-launched open; unchecking removes it there. */
function UnityTintToggleItem({ repo }: { repo: UnityRepo }): React.JSX.Element {
  const forkT = useForkTranslate()
  return (
    <DropdownMenuCheckboxItem
      checked={repo.unityWorktreeTint !== false}
      onSelect={(event) => {
        event.preventDefault()
        // Default-on: only an explicit false opts out.
        void updateUnityRepoSettings(repo.id, {
          unityWorktreeTint: repo.unityWorktreeTint === false
        })
      }}
    >
      {forkT(
        'auto.components.sidebar.WorktreeList.unityTintToggle',
        'Colour each Unity worktree differently'
      )}
    </DropdownMenuCheckboxItem>
  )
}

const UNITY_SIDEBAR_TINT_OPTIONS: readonly {
  mode: UnitySidebarTintMode
  labelKey: ForkTextKey
  labelFallback: string
}[] = [
  {
    mode: 'off',
    labelKey: 'auto.components.sidebar.WorktreeList.unityTintInSidebarOff',
    labelFallback: 'Off'
  },
  {
    mode: 'bar',
    labelKey: 'auto.components.sidebar.WorktreeList.unityTintInSidebarBar',
    labelFallback: 'Left colour bar'
  },
  {
    mode: 'wash',
    labelKey: 'auto.components.sidebar.WorktreeList.unityTintInSidebarWash',
    labelFallback: 'Row background tint'
  },
  {
    mode: 'chip',
    labelKey: 'auto.components.sidebar.WorktreeList.unityTintInSidebarChip',
    labelFallback: 'Right colour chip'
  }
]

/** Fork: echo that same worktree colour on the sidebar row. Defaults to the bar
 *  and is gated on the repo being a Unity project, so the sidebar stays plain
 *  for every project the tint would mean nothing in; the shape is a choice
 *  because each reads very differently at sidebar width. Hovering an option
 *  previews it on the live rows. */
function UnityTintInSidebarModeItem({ repo }: { repo: UnityRepo }): React.JSX.Element {
  const forkT = useForkTranslate()
  const mode = resolveUnitySidebarTintMode(repo.unityTintInSidebar)
  // The root menu can unmount the submenu without ever reporting a close.
  React.useEffect(() => () => setUnityTintSidebarPreview(repo.id, null), [repo.id])
  return (
    <DropdownMenuSub
      onOpenChange={(open) => {
        if (!open) {
          setUnityTintSidebarPreview(repo.id, null)
        }
      }}
    >
      <DropdownMenuSubTrigger>
        <Palette className="size-3.5" />
        {forkT(
          'auto.components.sidebar.WorktreeList.unityTintInSidebarMode',
          'Unity colour in the sidebar'
        )}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent onPointerLeave={() => setUnityTintSidebarPreview(repo.id, null)}>
        <DropdownMenuRadioGroup
          value={mode}
          onValueChange={(next) => {
            setUnityTintSidebarPreview(repo.id, null)
            void updateUnityRepoSettings(repo.id, {
              unityTintInSidebar: resolveUnitySidebarTintMode(next)
            })
          }}
        >
          {UNITY_SIDEBAR_TINT_OPTIONS.map((option) => (
            <DropdownMenuRadioItem
              key={option.mode}
              value={option.mode}
              onPointerEnter={() => setUnityTintSidebarPreview(repo.id, option.mode)}
              onFocus={() => setUnityTintSidebarPreview(repo.id, option.mode)}
            >
              {forkT(option.labelKey, option.labelFallback)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}

/** Fork feature: opt this repo's new worktrees into automatic Unity cache
 *  seeding. The first eligible creation also asks via a toast; either surface
 *  writes the same per-repo setting. */
function UnityAutoSeedToggleItem({ repo }: { repo: UnityRepo }): React.JSX.Element {
  const forkT = useForkTranslate()
  return (
    <DropdownMenuCheckboxItem
      checked={repo.unityAutoSeedCache === true}
      onSelect={(event) => {
        // A toggle should not dismiss the menu it lives in.
        event.preventDefault()
        void updateUnityRepoSettings(repo.id, {
          unityAutoSeedCache: repo.unityAutoSeedCache !== true
        })
      }}
    >
      {forkT(
        'auto.components.sidebar.WorktreeList.unityAutoSeedToggle',
        'Auto-copy Unity cache into new worktrees'
      )}
    </DropdownMenuCheckboxItem>
  )
}
