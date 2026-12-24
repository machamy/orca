import React, { useEffect } from 'react'
import { installUnityAutoSeedOffer } from '../hooks/unity-auto-seed-offer'
import { UnityEditorShortcuts } from './UnityEditorShortcuts'

/** Fork: everything the fork keeps mounted for the whole app window. */
export function ForkAppServices(): React.JSX.Element {
  useEffect(installUnityAutoSeedOffer, [])
  return <UnityEditorShortcuts />
}
