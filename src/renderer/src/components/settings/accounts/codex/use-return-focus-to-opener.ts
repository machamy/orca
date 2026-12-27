import { useEffect, useLayoutEffect, useRef } from 'react'

/** Fork: for a dialog opened from a menu item, which is gone by the time the dialog closes. Give the
 *  result to `onCloseAutoFocus`; focus then goes back to the button that led to the dialog. */
export function useReturnFocusToOpener(open: boolean): (event: Event) => void {
  const opener = useRef<HTMLElement | null>(null)
  const stopWaiting = useRef<(() => void) | null>(null)

  useLayoutEffect(() => {
    if (open) {
      stopWaiting.current?.()
      opener.current = openerOf(document.activeElement)
    }
  }, [open])
  useEffect(() => () => stopWaiting.current?.(), [])

  return (event) => {
    const button = opener.current
    if (!button?.isConnected) {
      return
    }
    event.preventDefault()
    if (!button.matches(':disabled')) {
      button.focus()
      return
    }
    // A stopped sign-in keeps its button disabled until the CLI has ended.
    const enabled = new MutationObserver(() => {
      if (!button.matches(':disabled')) {
        enabled.disconnect()
        if (document.activeElement === document.body) {
          button.focus()
        }
      }
    })
    enabled.observe(button, { attributeFilter: ['disabled'] })
    stopWaiting.current = () => enabled.disconnect()
  }
}

function openerOf(focused: Element | null): HTMLElement | null {
  const trigger = focused?.closest('[role="menu"]')?.getAttribute('aria-labelledby')
  const opener = trigger ? document.getElementById(trigger) : focused
  return opener instanceof HTMLElement && opener !== document.body ? opener : null
}
