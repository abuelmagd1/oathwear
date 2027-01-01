import { useEffect } from 'react'
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient'

const SESSION_FLAG = 'oathwear_visit_logged'

// Logs one row in `site_visits` the first time this browser tab opens the
// storefront in its current session — not on every route change within
// that session, so clicking around the site doesn't inflate the count.
// Closing the tab and coming back later starts a fresh sessionStorage, so
// it logs again — that's the right behavior for a "visitors" counter
// (distinct visits) rather than a "page views" counter (every click).
// Silently does nothing if Supabase isn't configured or the insert fails
// — a missed visit log should never interrupt or slow down someone
// actually browsing the site.
export function useLogVisit() {
  useEffect(() => {
    if (!isSupabaseConfigured) return
    if (sessionStorage.getItem(SESSION_FLAG)) return
    sessionStorage.setItem(SESSION_FLAG, '1')
    supabase.from('site_visits').insert({ path: window.location.pathname }).then(({ error }) => {
      if (error) console.error('[OATHWEAR] Failed to log visit:', error.message)
    })
  }, [])
}
