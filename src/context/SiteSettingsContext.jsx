import { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react'
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient'

const SiteSettingsContext = createContext(null)

export function SiteSettingsProvider({ children }) {
  const [settings, setSettings] = useState({})
  const [loading, setLoading] = useState(isSupabaseConfigured)

  const refresh = useCallback(async () => {
    if (!isSupabaseConfigured) { setLoading(false); return }
    try {
      const { data, error } = await supabase.from('site_settings').select('*')
      if (!error && data) {
        const map = {}
        data.forEach(row => { map[row.key] = row.value })
        setSettings(map)
      }
    } catch (err) {
      console.error('[OATHWEAR] Failed to load site settings:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { refresh() }, [refresh])

  // Returns the admin's saved text for this key, or `fallback` if nothing
  // has been set (or it was cleared back to blank) — callers always get
  // something sensible to render.
  function getText(key, fallback = '') {
    const value = settings[key]
    return value && value.trim() ? value : fallback
  }

  // Same as getText, but for values the admin panel stores as JSON (right
  // now: the offers list). Swallows a parse failure and returns fallback
  // rather than throwing, since a single malformed row in site_settings
  // shouldn't be able to crash every page that reads settings.
  function getJSON(key, fallback = null) {
    const value = settings[key]
    if (!value) return fallback
    try {
      return JSON.parse(value)
    } catch {
      return fallback
    }
  }

  return (
    <SiteSettingsContext.Provider value={useMemo(() => ({ settings, loading, getText, getJSON, refresh }), [settings, loading, getText, getJSON, refresh])}>
      {children}
    </SiteSettingsContext.Provider>
  )
}

export function useSiteSettings() {
  const ctx = useContext(SiteSettingsContext)
  if (!ctx) throw new Error('useSiteSettings must be used within SiteSettingsProvider')
  return ctx
}
