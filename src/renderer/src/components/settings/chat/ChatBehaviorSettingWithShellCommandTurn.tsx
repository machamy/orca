import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { ChatBehaviorSetting as UpstreamChatBehaviorSetting } from './ChatBehaviorSetting'
import { NativeChatShellCommandTurnSetting } from './NativeChatShellCommandTurnSetting'

/** Upstream's chat behavior rows, then whether `!cmd` starts a turn. */
export function ChatBehaviorSetting(
  props: React.ComponentProps<typeof UpstreamChatBehaviorSetting>
): React.JSX.Element {
  const { settings, updateSettings, forceVisible } = props
  return (
    <>
      <UpstreamChatBehaviorSetting {...props} />
      {!isWebClientLocation() && (
        <NativeChatShellCommandTurnSetting
          settings={settings}
          updateSettings={updateSettings}
          forceVisible={forceVisible}
        />
      )}
    </>
  )
}
