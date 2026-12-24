import type React from 'react'
import { IS_INTERNAL_BUILD, IS_PUBLIC_FORK_BUILD } from '../../../../../shared/internal-build'
import { AutomaticUpdatesSetting as UpstreamAutomaticUpdatesSetting } from './AutomaticUpdatesSetting'
import { ReleaseChannelSection as UpstreamReleaseChannelSection } from './ReleaseChannelSection'
import { UpdateDelaySetting as UpstreamUpdateDelaySetting } from './UpdateDelaySetting'

/** Hidden on public fork builds, which never install an official release by themselves. */
export function AutomaticUpdatesSetting(props: {
  appVersion?: string | null
  forceVisible?: boolean
}): React.JSX.Element | null {
  return IS_PUBLIC_FORK_BUILD ? null : <UpstreamAutomaticUpdatesSetting {...props} />
}

/** Hidden on internal builds, which take each version as soon as it is in the company folder. */
export function UpdateDelaySetting(props: { forceVisible?: boolean }): React.JSX.Element | null {
  return IS_INTERNAL_BUILD ? null : <UpstreamUpdateDelaySetting {...props} />
}

/** Hidden on internal builds, which refuse every build chosen by name. */
export function ReleaseChannelSection(): React.JSX.Element | null {
  return IS_INTERNAL_BUILD ? null : <UpstreamReleaseChannelSection />
}
