import { createContext } from 'react'

/** Leaves shell mode; null while the draft is not a shell command. */
export const MobileNativeChatShellModeContext = createContext<(() => void) | null>(null)
