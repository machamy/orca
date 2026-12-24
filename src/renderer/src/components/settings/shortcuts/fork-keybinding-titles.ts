import { forkTranslate } from '@/i18n/fork-translate'

export const FORK_KEYBINDING_TITLES = {
  'unity.openEditor': () => forkTranslate('keybindings.title.unityOpenEditor', 'Open in Unity'),
  'unity.openRider': () => forkTranslate('keybindings.title.unityOpenRider', 'Open in Rider')
}
