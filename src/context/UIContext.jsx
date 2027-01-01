import { createContext, useCallback, useContext, useEffect, useRef, useState, useMemo } from 'react'

const UIContext = createContext(null)

const THEME_KEY = 'oathwear_theme'

// Light is the default for every visitor — we deliberately don't read the
// OS-level prefers-color-scheme here, since the requirement is "light
// unless the person picks dark themselves." Only a saved choice from a
// previous visit overrides that.
function getInitialTheme() {
  if (typeof window === 'undefined') return 'light'
  try {
    const saved = window.localStorage.getItem(THEME_KEY)
    return saved === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

export function UIProvider({ children }) {
  const [cartOpen, setCartOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [toast, setToast] = useState({ show: false, message: '' })
  const [theme, setTheme] = useState(getInitialTheme)
  // Session-only (not localStorage) — an admin browsing on a shared or
  // public machine shouldn't have edit affordances silently still on the
  // next time someone opens the site in that browser.
  const [editMode, setEditMode] = useState(false)
  const toastTimer = useRef(null)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    try { window.localStorage.setItem(THEME_KEY, theme) } catch { /* storage unavailable */ }
  }, [theme])

  const toggleTheme = useCallback(() => {
    setTheme(t => (t === 'dark' ? 'light' : 'dark'))
  }, [])

  const showToast = useCallback((message) => {
    setToast({ show: true, message })
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast({ show: false, message: '' }), 2400)
  }, [])

  useEffect(() => () => clearTimeout(toastTimer.current), [])

  const closeAll = useCallback(() => {
    setCartOpen(false)
    setSearchOpen(false)
    setMobileMenuOpen(false)
  }, [])

  // Global Escape support — every overlay in the app (cart drawer, search,
  // mobile menu) is expected to close on Escape; the search overlay even
  // displays an "ESC" hint, so this needs to actually work everywhere.
  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape') closeAll()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [closeAll])

  const value = useMemo(() => ({
    cartOpen, setCartOpen,
    searchOpen, setSearchOpen,
    mobileMenuOpen, setMobileMenuOpen,
    toast, showToast,
    theme, toggleTheme,
    editMode, setEditMode,
    closeAll
  }), [cartOpen, searchOpen, mobileMenuOpen, toast, theme, editMode, closeAll])

  return (
    <UIContext.Provider value={value}>
      {children}
    </UIContext.Provider>
  )
}

export function useUI() {
  const ctx = useContext(UIContext)
  if (!ctx) throw new Error('useUI must be used within UIProvider')
  return ctx
}
