import type { NativeChatStructuredComposerTransport } from './submit/native-chat-structured-composer-transport'

/** What the composer field takes from a structured session; a terminal chat has none of it. */
export function structuredComposerFieldProps(
  transport: NativeChatStructuredComposerTransport | undefined
) {
  return {
    numberImages: Boolean(transport),
    shellCommands: Boolean(transport),
    attachmentEnvironmentId: transport?.runtimeEnvironmentId ?? undefined,
    sessionOptionsPickerRequest: transport?.optionPickerRequest ?? null,
    harnessSwitch: transport?.harnessSwitch ?? null
  }
}
