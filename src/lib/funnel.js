import { supabase, isSupabaseConfigured } from './supabaseClient'
import { isInternalTraffic } from './internalTraffic'

// Our own copy of the shopping funnel, stored in Supabase (table
// `funnel_events`) so the admin "Marketing" page can show it even when the
// Meta Pixel is blocked by a visitor's ad-blocker. One anonymous random id per
// browser tab session ties a visitor's steps together — no name, phone or
// email is ever stored here.
//
// Fire-and-forget on purpose: a failed log must never slow down or interrupt
// someone who is shopping.
const SID_KEY = 'ow_funnel_sid'

function sessionId() {
  try {
    let id = sessionStorage.getItem(SID_KEY)
    if (!id) {
      id = (typeof crypto !== 'undefined' && crypto.randomUUID)
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
      sessionStorage.setItem(SID_KEY, id)
    }
    return id
  } catch {
    return null
  }
}

// event: 'view_content' | 'add_to_cart' | 'initiate_checkout'
export function logFunnelEvent(event, { productId = null, value = null } = {}) {
  try {
    if (!isSupabaseConfigured || isInternalTraffic()) return
    const sid = sessionId()
    if (!sid) return
    supabase
      .from('funnel_events')
      .insert({ session_id: sid, event, product_id: productId, value })
      .then(({ error }) => {
        if (error) console.warn('[OATHWEAR] funnel log skipped:', error.message)
      }, () => { /* network failure: ignore */ })
  } catch { /* never break the storefront */ }
}
