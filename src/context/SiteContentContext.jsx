import { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react'
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient'

const SiteContentContext = createContext(null)

export function SiteContentProvider({ children }) {
  const [content, setContent] = useState({})
  const [loading, setLoading] = useState(isSupabaseConfigured)

  const refresh = useCallback(async () => {
    if (!isSupabaseConfigured) { setLoading(false); return }
    // select('*') on purpose, not named columns: if image_fit/image_position
    // haven't been added yet (schema.sql not re-run since they were
    // introduced), a named-column select fails outright and every image
    // driven by this context vanishes. select('*') just returns whatever
    // columns exist, and the || defaults below cover the rest.
    try {
      const { data, error } = await supabase.from('site_content').select('*')
      if (!error && data) {
        const map = {}
        data.forEach(row => {
          map[row.key] = row.image_url
            ? { url: row.image_url, fit: row.image_fit || 'cover', position: row.image_position || 'center', zoom: row.image_zoom || 100 }
            : null
        })
        setContent(map)
      }
    } catch (err) {
      console.error('[OATHWEAR] Failed to load site content:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { refresh() }, [refresh])

  // Looks up a homepage image slot by key (e.g. 'hero', 'collection_men').
  // Returns just the URL, or null if the admin hasn't set one — callers
  // that only need to check "is something set" or render a plain <img> use
  // this. Use getImageMeta for the fit/position too.
  function getImage(key) {
    return content[key]?.url || null
  }

  function getImageMeta(key) {
    return content[key] || null
  }

  return (
    <SiteContentContext.Provider value={useMemo(() => ({ content, loading, getImage, getImageMeta, refresh }), [content, loading, getImage, getImageMeta, refresh])}>
      {children}
    </SiteContentContext.Provider>
  )
}

export function useSiteContent() {
  const ctx = useContext(SiteContentContext)
  if (!ctx) throw new Error('useSiteContent must be used within SiteContentProvider')
  return ctx
}
