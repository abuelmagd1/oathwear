// Supabase Edge Function: meta-capi-purchase
//
// Sends a server-side "Purchase" to Meta (Conversions API) when an order that
// was paid by e-wallet / InstaPay is confirmed in the admin panel — i.e. when
// its status leaves "confirmed". Cash-on-delivery orders are NOT handled
// here: the browser already reports those at placement.
//
// Trigger: a Database Webhook on public.orders (UPDATE) that POSTs
// { type, record, old_record } to this function — see supabase/NOTES-AR.md.
//
// Secrets (supabase secrets set ...):
//   META_ACCESS_TOKEN   required — Events Manager → Pixel → Settings → Conversions API
//   WEBHOOK_SECRET      required — any long random string; the webhook sends it as x-webhook-secret
//   META_PIXEL_ID       optional — defaults to the store's pixel
//   META_GRAPH_VERSION  optional — defaults to v24.0
//   META_TEST_EVENT_CODE optional — from Events Manager → Test events (remove for production)
//   SITE_URL            optional — defaults to https://oathwear.vercel.app

const PIXEL_ID = Deno.env.get('META_PIXEL_ID') ?? '1900940954221668'
const ACCESS_TOKEN = Deno.env.get('META_ACCESS_TOKEN')
const WEBHOOK_SECRET = Deno.env.get('WEBHOOK_SECRET')
const GRAPH_VERSION = Deno.env.get('META_GRAPH_VERSION') ?? 'v24.0'
const TEST_EVENT_CODE = Deno.env.get('META_TEST_EVENT_CODE')
const SITE_URL = Deno.env.get('SITE_URL') ?? 'https://oathwear.vercel.app'

// An order counts as "paid" once it has moved on from "confirmed" to one of these.
const PAID_STATUSES = ['processing', 'shipped', 'delivered']

async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('')
}

// Egyptian mobile numbers: 01xxxxxxxxx -> 201xxxxxxxxx (Meta wants the country code, digits only).
function normalizePhone(raw: string): string {
  let digits = String(raw || '').replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (digits.startsWith('0')) digits = '20' + digits.slice(1)
  return digits
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
  if (!ACCESS_TOKEN || !WEBHOOK_SECRET) return json({ error: 'function_not_configured' }, 500)
  if (req.headers.get('x-webhook-secret') !== WEBHOOK_SECRET) return json({ error: 'unauthorized' }, 401)

  let payload: any
  try { payload = await req.json() } catch { return json({ error: 'bad_json' }, 400) }

  const { type, record, old_record: oldRecord } = payload ?? {}
  if (type !== 'UPDATE' || !record) return json({ skipped: 'not_an_update' })

  const isFirstPaidTransition =
    oldRecord?.status === 'confirmed' && PAID_STATUSES.includes(record.status)
  if (!isFirstPaidTransition) return json({ skipped: 'status_change_not_relevant' })
  if (record.payment_method === 'cod') return json({ skipped: 'cod_reported_by_browser' })

  let items: any[] = []
  try { items = typeof record.items === 'string' ? JSON.parse(record.items) : (record.items ?? []) } catch { items = [] }
  const contents = (Array.isArray(items) ? items : [])
    .filter(i => i && (i.id ?? i.product_id))
    .map(i => ({ id: String(i.id ?? i.product_id), quantity: Number(i.qty) || 1, item_price: Number(i.price) || 0 }))

  const userData: Record<string, unknown> = {}
  const phone = normalizePhone(record.phone)
  if (phone) userData.ph = [await sha256(phone)]
  userData.country = [await sha256('eg')]

  const event: Record<string, unknown> = {
    event_name: 'Purchase',
    event_time: Math.floor(Date.now() / 1000),
    event_id: record.order_number,
    action_source: 'website',
    event_source_url: `${SITE_URL}/order-confirmation`,
    user_data: userData,
    custom_data: {
      currency: 'EGP',
      value: Number(record.total) || 0,
      content_type: 'product',
      content_ids: contents.map(c => c.id),
      contents,
      num_items: contents.reduce((s, c) => s + c.quantity, 0),
      order_id: record.order_number
    }
  }

  const body: Record<string, unknown> = { data: [event], access_token: ACCESS_TOKEN }
  if (TEST_EVENT_CODE) body.test_event_code = TEST_EVENT_CODE

  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${PIXEL_ID}/events`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })
  const result = await res.json().catch(() => ({}))
  if (!res.ok) {
    console.error('[meta-capi-purchase] Meta rejected the event:', JSON.stringify(result))
    return json({ error: 'meta_rejected', details: result }, 502)
  }
  return json({ sent: true, order: record.order_number, result })
})
