import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { ChatBehaviorSetting as UpstreamChatBehaviorSetting } from './ChatBehaviorSetting'
import { NativeChatShellCommandTurnSetting } from './NativeChatShellCommandTurnSetting'

/** Upstream's chat behavior rows, then whether `!cmd` starts a turn. */
export function ChatBehaviorSetting(
  props: React.ComponentProps<typeof UpstreamChatBehaviorSetting>
): React.JSX.Element {
  const { settings, updateSettings, hostScope, forceVisible } = props
  // Each computer obeys its own copy of the setting, and this row writes only this one's.
  const reachesItsChats = hostScope.target.kind === 'local' && !isWebClientLocation()
  return (
    <>
      <UpstreamChatBehaviorSetting {...props} />
      {reachesItsChats && (
        <NativeChatShellCommandTurnSetting
          settings={settings}
          updateSettings={updateSettings}
          forceVisible={forceVisible}
        />
      )}
    </>
  )
}
