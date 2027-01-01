import { useEffect, useRef } from 'react'

const FOCUSABLE = 'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])'

// Traps Tab/Shift+Tab focus inside the given container while `active` is
// true, moves focus into the panel on open, and restores focus to whatever
// was focused before the panel opened once it closes. Used by every
// overlay in the app (cart drawer, search, mobile menu, modals) so
// keyboard and screen-reader users are never dropped into — or stuck
// behind — a panel they can't navigate out of.
export function useFocusTrap(active) {
  const ref = useRef(null)
  const previouslyFocused = useRef(null)

  useEffect(() => {
    if (!active) return
    previouslyFocused.current = document.activeElement

    const node = ref.current
    const focusFirst = () => {
      const focusables = node?.querySelectorAll(FOCUSABLE)
      if (focusables && focusables.length) focusables[0].focus()
      else node?.focus()
    }
    const t = setTimeout(focusFirst, 60)

    function onKeyDown(e) {
      if (e.key !== 'Tab' || !node) return
      const focusables = Array.from(node.querySelectorAll(FOCUSABLE)).filter(el => el.offsetParent !== null)
      if (!focusables.length) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)

    return () => {
      clearTimeout(t)
      document.removeEventListener('keydown', onKeyDown)
      if (previouslyFocused.current && document.contains(previouslyFocused.current)) {
        previouslyFocused.current.focus()
      }
    }
  }, [active])

  return ref
}
