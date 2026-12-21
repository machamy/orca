import type { AppState } from '@/store/types'
import type { RuntimeStatuses } from '@/store/slices/runtime-status/views/runtime-status-owner'
import { selectEphemeralVmHostLifecycles } from '@/store/slices/ephemeral-vm/ephemeral-vm-lifecycle'
import { persistedUIValuesEqual } from '../../../../../../shared/collections/persisted-ui-equality'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import { selectWslHostsServing } from '../../../../runtime/hosts/wsl/use-wsl-hosts-enabled'
import {
  type SidebarHostOption,
  type buildSidebarHostOptions,
  sidebarHostSemantics
} from '../controls/sidebar-host-options'

type BuildSidebarHostOptions = typeof buildSidebarHostOptions

/** Memoizes host options per input; the caller supplies the builder so its host reads stay counted there. */
export function createSidebarHostOptionsSelector(build: BuildSidebarHostOptions) {
  let prev: Parameters<BuildSidebarHostOptions>[0] | undefined
  let result: SidebarHostOption[] = []
  return (
    state: AppState,
    statuses: RuntimeStatuses,
    repos: readonly Repo[],
    settings: AppState['settings'],
    hostLabelOverrides: Parameters<BuildSidebarHostOptions>[0]['hostLabelOverrides']
  ): SidebarHostOption[] => {
    const wslHostsEnabled = selectWslHostsServing(state)
    const wslHostServerFilesMissing = state.wslHostServerFiles === 'missing'
    const ephemeralVmHosts = selectEphemeralVmHostLifecycles(state)
    if (
      prev &&
      prev.repos === repos &&
      prev.sshTargetLabels === state.sshTargetLabels &&
      prev.sshConnectionStates === state.sshConnectionStates &&
      prev.settings === settings &&
      prev.runtimeStatusByEnvironmentId === statuses &&
      prev.runtimeEnvironments === state.runtimeEnvironments &&
      prev.hostLabelOverrides === hostLabelOverrides &&
      prev.wslHostStatuses === state.wslHostStatuses &&
      prev.wslHostsEnabled === wslHostsEnabled &&
      prev.wslHostServerFilesMissing === wslHostServerFilesMissing &&
      prev.ephemeralVmHosts === ephemeralVmHosts
    ) {
      return result
    }
    prev = {
      repos,
      sshTargetLabels: state.sshTargetLabels,
      sshConnectionStates: state.sshConnectionStates,
      settings,
      runtimeEnvironments: state.runtimeEnvironments,
      runtimeStatusByEnvironmentId: statuses,
      hostLabelOverrides,
      wslHostStatuses: state.wslHostStatuses,
      wslHostsEnabled,
      wslHostServerFilesMissing,
      ephemeralVmHosts
    }
    const next = build(prev)
    if (!persistedUIValuesEqual(result.map(sidebarHostSemantics), next.map(sidebarHostSemantics))) {
      result = next
    }
    return result
  }
}
