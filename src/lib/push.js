import { supabase } from './supabaseClient'

// VAPID *public* key — safe to ship in client code by design.
export const VAPID_PUBLIC_KEY = 'BP7tY6LboBOIdpQc9Hsg_W5n-1PjIOIflqyZWQH7BpQ2CIIUGA8JIkRZ_IJJamqOO3JyQrx5Xssn4SnhQzjILS8'

const OPT_OUT_KEY = 'ow_push_opt_out'

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = atob(base64)
  return Uint8Array.from([...rawData].map(c => c.charCodeAt(0)))
}

export function isPushSupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

// Remembers that the admin turned notifications off ON PURPOSE on this
// browser, so the automatic re-subscribe below never turns them back on.
export function setPushOptOut(value) {
  try {
    if (value) localStorage.setItem(OPT_OUT_KEY, '1')
    else localStorage.removeItem(OPT_OUT_KEY)
  } catch { /* storage blocked — nothing to remember */ }
}

function isPushOptedOut() {
  try { return localStorage.getItem(OPT_OUT_KEY) === '1' } catch { return false }
}

export function deviceTimezone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo' } catch { return 'Africa/Cairo' }
}

export async function getCurrentEndpoint() {
  if (!isPushSupported()) return null
  try {
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    return sub ? sub.endpoint : null
  } catch { return null }
}

// Makes sure this browser's subscription has a matching row in the
// database (inserts it only if it's missing).
async function saveSubscription(sub, adminId) {
  const json = sub.toJSON()
  const { data: existing, error: selectError } = await supabase
    .from('push_subscriptions')
    .select('id')
    .eq('endpoint', json.endpoint)
    .maybeSingle()
  if (selectError) throw selectError
  if (existing) return

  const row = {
    admin_id: adminId,
    endpoint: json.endpoint,
    p256dh: json.keys.p256dh,
    auth: json.keys.auth,
    device_label: navigator.userAgent.slice(0, 80),
    tz: deviceTimezone()
  }
  let { error } = await supabase.from('push_subscriptions').insert(row)
  // PGRST204 = the "tz" column doesn't exist yet (SQL migration not run
  // yet) — retry without it so enabling notifications never breaks.
  if (error && error.code === 'PGRST204') {
    const { tz, ...withoutTz } = row
    ;({ error } = await supabase.from('push_subscriptions').insert(withoutTz))
  }
  // 23505 = this exact endpoint is already saved — harmless.
  if (error && error.code !== '23505') throw error
}

// Returns 'on' | 'off' | 'denied' | 'unsupported'.
//
// - Browser subscription exists            -> make sure the DB row exists -> 'on'
// - Subscription missing but permission is
//   already "granted" (and the admin didn't
//   turn it off on purpose)                -> silently subscribe again, NO prompt
// - allowPrompt=true (admin clicked enable) -> may show the browser prompt
export async function ensurePushSubscription(adminId, { allowPrompt = false } = {}) {
  if (!isPushSupported()) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'

  // Ask the browser not to evict this site's data (service worker + push
  // subscription) under storage pressure. Best-effort.
  try { navigator.storage?.persist?.() } catch { /* ignore */ }

  const reg = await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()

  if (!sub) {
    if (!allowPrompt && isPushOptedOut()) return 'off'
    if (Notification.permission !== 'granted') {
      if (!allowPrompt) return 'off'
      const result = await Notification.requestPermission()
      if (result !== 'granted') return result === 'denied' ? 'denied' : 'off'
    }
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
    })
  }

  if (allowPrompt) setPushOptOut(false)
  await saveSubscription(sub, adminId)
  return 'on'
}
