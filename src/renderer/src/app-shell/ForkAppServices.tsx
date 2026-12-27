import React, { useEffect } from 'react'
import { offerFilePreviewToEditor } from '@/components/browser-pane/navigate/offer-file-preview-to-editor'
import { registerFilePreviewEditorOffer } from '@/lib/browser/documents/file-preview-editor-handoff'
import { installUnityAutoSeedOffer } from '../hooks/unity-auto-seed-offer'
import { UnityEditorShortcuts } from './UnityEditorShortcuts'

/** Fork: everything the fork keeps mounted for the whole app window. */
export function ForkAppServices(): React.JSX.Element {
  useEffect(installUnityAutoSeedOffer, [])
  useEffect(() => registerFilePreviewEditorOffer(offerFilePreviewToEditor), [])
  return <UnityEditorShortcuts />
}
