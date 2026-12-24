import { useState } from 'react'
import { IS_INTERNAL_BUILD, IS_PUBLIC_FORK_BUILD } from '../../../../../shared/internal-build'
import { AutomaticUpdatesSetting as UpstreamAutomaticUpdatesSetting } from './AutomaticUpdatesSetting'
import { ReleaseChannelSection as UpstreamReleaseChannelSection } from './ReleaseChannelSection'
import { showsUpdateDelay } from './fork-update-search'
import { UpdateDelaySetting as UpstreamUpdateDelaySetting } from './UpdateDelaySetting'

/** Hidden on public fork builds, which never install an official release by themselves. */
export function AutomaticUpdatesSetting(props: {
  appVersion?: string | null
  forceVisible?: boolean
}): React.JSX.Element | null {
  return IS_PUBLIC_FORK_BUILD ? null : <UpstreamAutomaticUpdatesSetting {...props} />
}

export function UpdateDelaySetting(props: { forceVisible?: boolean }): React.JSX.Element | null {
  // Fixed while the page is open, so turning the delay off does not take the row away.
  const [shown] = useState(showsUpdateDelay)
  return shown ? <UpstreamUpdateDelaySetting {...props} /> : null
}

/** Hidden on internal builds, which refuse every build chosen by name. */
export function ReleaseChannelSection(): React.JSX.Element | null {
  return IS_INTERNAL_BUILD ? null : <UpstreamReleaseChannelSection />
}
