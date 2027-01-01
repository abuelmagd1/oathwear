import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabaseClient'
import { formatPrice } from '../../lib/currency'
import { isInternalTraffic, setInternalTraffic } from '../../lib/internalTraffic'
import { parseMarketingSettings } from '../../lib/pixel'
import { useSiteSettings } from '../../context/SiteSettingsContext'
import { useUI } from '../../context/UIContext'
import { paymentMethodLabel } from '../../data/payment'

const PIXEL_ID = '1900940954221668'
const EVENTS_MANAGER_URL = `https://business.facebook.com/events_manager2/list/pixel/${PIXEL_ID}/overview`

const PERIODS = [
  { key: 'today', label: 'Today' },
  { key: '7', label: 'Last 7 Days' },
  { key: '30', label: 'Last 30 Days' },
  { key: 'month', label: 'This Month' },
  { key: 'custom', label: 'Custom Range' }
]

// "YYYY-MM-DD" -> local midnight. (new Date('2026-08-23') is UTC and can land
// on the previous day in Egypt.)
function parseLocalDate(value) {
  const [y, m, d] = value.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function getRange(key, customStart, customEnd) {
  const now = new Date()
  const soon = new Date(now.getTime() + 60 * 1000)
  let start
  let end = soon
  if (key === 'today') {
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  } else if (key === '7' || key === '30') {
    start = new Date(now.getTime() - Number(key) * 24 * 60 * 60 * 1000)
  } else if (key === 'month') {
    start = new Date(now.getFullYear(), now.getMonth(), 1)
  } else {
    start = parseLocalDate(customStart)
    const last = parseLocalDate(customEnd)
    end = new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1)
  }
  return { start: start.toISOString(), end: end.toISOString() }
}

// Orders are fetched page by page: Supabase returns at most 1,000 rows per request.
async function fetchOrders(startISO, endISO) {
  const rows = []
  const PAGE = 1000
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('orders')
      .select('id, created_at, status, total, payment_method, items')
      .gte('created_at', startISO)
      .lt('created_at', endISO)
      .order('created_at', { ascending: false })
      .range(from, from + PAGE - 1)
    if (error) throw error
    rows.push(...(data || []))
    if (!data || data.length < PAGE) break
  }
  return rows
}

function pct(n, d) {
  if (n === null || d === null || !d) return null
  return Math.min(100, Math.round((n / d) * 100))
}

function Panel({ title, hint, children }) {
  return (
    <div className="stats-panel" style={{ border: '1px solid var(--border)', marginBottom: 20 }}>
      <h2>{title}</h2>
      {hint && <p style={{ color: 'var(--muted)', fontSize: 13, margin: '-8px 0 16px' }}>{hint}</p>}
      {children}
    </div>
  )
}

function buildInsights({ visitsN, stageMap, ordersCount, awaiting, productRows, funnelReady }) {
  const out = []
  if (visitsN !== null && visitsN < 30) {
    out.push({ tone: 'info', text: 'Traffic is still low in this period, so the percentages swing a lot. Judge trends over a few weeks, not a few days.' })
  }
  if (funnelReady) {
    const views = stageMap.view_content || 0
    const carts = stageMap.add_to_cart || 0
    const checkouts = stageMap.initiate_checkout || 0
    // The biggest leak with paid traffic is usually at the very top: people who
    // land and never open a product.
    if (visitsN !== null && visitsN >= 100 && views / visitsN < 0.2) {
      out.push({ tone: 'warn', text: `Only ${Math.round((views / visitsN) * 100)}% of visitors open a product, so most leave from the first page they land on. For ad traffic, check where the ad sends people (a product or collection page usually works better than the home page), how fast the first screen loads on a phone, and whether that screen shows what you sell right away. Step counts only began when the funnel counter was installed, so compare using a date range that starts after that day.` })
    }
    if (views >= 20 && carts / views < 0.05) {
      out.push({ tone: 'warn', text: 'Fewer than 5% of people who open a product add it to the cart. Look at product photos, price, size availability, and whether the Add to Cart button is easy to find on a phone.' })
    }
    if (carts >= 10 && checkouts / carts < 0.5) {
      out.push({ tone: 'warn', text: 'More than half of the people who add to cart never reach checkout. Check that the shipping cost is clear early and that the cart makes the next step obvious.' })
    }
    if (checkouts >= 10 && ordersCount / checkouts < 0.5) {
      out.push({ tone: 'warn', text: "More than half of the people who start checkout don't finish. Common causes: shipping cost showing up late, unclear transfer instructions, or a form that is tiring on a phone." })
    }
    const ignored = productRows.filter(p => p.views >= 20 && p.carts === 0)
    if (ignored.length > 0) {
      out.push({ tone: 'warn', text: `Viewed often but never added to the cart: ${ignored.slice(0, 3).map(p => p.name).join(', ')}. Worth checking their price, photos and sizes.` })
    }
  }
  if (awaiting.count > 0) {
    out.push({ tone: 'warn', text: `${awaiting.count} transfer order${awaiting.count > 1 ? 's' : ''} (${formatPrice(awaiting.total)}) still waiting for payment confirmation. Verify them in Orders.` })
  }
  if (out.length === 0) out.push({ tone: 'info', text: 'Nothing needs attention right now.' })
  return out
}

export default function AdminMarketing() {
  const { showToast } = useUI()
  const { settings, refresh: refreshSettings } = useSiteSettings()
  const [periodKey, setPeriodKey] = useState('7')
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [visits, setVisits] = useState(null)
  const [funnel, setFunnel] = useState(null) // { stages, products } or null when not set up
  const [funnelProblem, setFunnelProblem] = useState(null)
  const [orders, setOrders] = useState([])
  const [awaiting, setAwaiting] = useState({ count: 0, total: 0, list: [] })
  const [names, setNames] = useState({})

  const saved = parseMarketingSettings(settings?.marketing)
  const [draftEnabled, setDraftEnabled] = useState(saved.enabled)
  const [draftAfterPay, setDraftAfterPay] = useState(saved.purchaseAfterPayment)
  const [savingSettings, setSavingSettings] = useState(false)
  const customIncomplete = periodKey === 'custom' && (!customStart || !customEnd || customStart > customEnd)

  const [internal, setInternal] = useState(isInternalTraffic())
  const [pixelDetected, setPixelDetected] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    if (periodKey === 'custom' && (!customStart || !customEnd || customStart > customEnd)) {
      setLoading(false)
      return
    }
    const { start, end } = getRange(periodKey, customStart, customEnd)
    try {
      const [orderRows, visitsRes, funnelRes, awaitingRes, productsRes] = await Promise.all([
        fetchOrders(start, end),
        supabase.from('site_visits').select('id', { count: 'exact', head: true }).gte('created_at', start).lt('created_at', end),
        supabase.rpc('funnel_summary', { p_start: start, p_end: end }),
        supabase.from('orders').select('id, order_number, total, created_at').neq('payment_method', 'cod').eq('status', 'confirmed').order('created_at', { ascending: true }).limit(200),
        supabase.from('products').select('id, name')
      ])
      setOrders(orderRows)
      setVisits(visitsRes.error ? null : (visitsRes.count ?? 0))
      if (funnelRes.error) {
        setFunnel(null)
        setFunnelProblem(funnelRes.error.message)
      } else {
        setFunnel(funnelRes.data)
        setFunnelProblem(null)
      }
      const aw = awaitingRes.data || []
      setAwaiting({ count: aw.length, total: aw.reduce((s, o) => s + (Number(o.total) || 0), 0), list: aw.slice(0, 5) })
      const map = {}
      ;(productsRes.data || []).forEach(p => { map[String(p.id)] = p.name })
      setNames(map)
    } catch (e) {
      setLoadError(e?.message || 'Unknown error')
    } finally {
      setLoading(false)
    }
  }, [periodKey, customStart, customEnd])

  useEffect(() => { load() }, [load])

  // Keep the settings form in step with what is actually saved.
  useEffect(() => {
    const current = parseMarketingSettings(settings?.marketing)
    setDraftEnabled(current.enabled)
    setDraftAfterPay(current.purchaseAfterPayment)
  }, [settings?.marketing])

  // The Meta script defines fbq.getState once it has really loaded. If it is
  // missing, an ad-blocker may be hiding it — Meta Pixel Helper confirms.
  useEffect(() => {
    const t = setTimeout(() => {
      try { setPixelDetected(typeof window.fbq?.getState === 'function') } catch { setPixelDetected(false) }
    }, 1500)
    return () => clearTimeout(t)
  }, [])

  function toggleInternal() {
    const next = !internal
    setInternalTraffic(next)
    setInternal(next)
  }

  async function saveSettings() {
    setSavingSettings(true)
    const { error } = await supabase.from('site_settings').upsert({
      key: 'marketing',
      value: JSON.stringify({ pixelEnabled: draftEnabled, purchaseAfterPayment: draftAfterPay }),
      updated_at: new Date().toISOString()
    })
    setSavingSettings(false)
    if (error) {
      showToast(`Couldn't save: ${error.message}`)
      return
    }
    await refreshSettings()
    showToast('Marketing settings saved. Shoppers get them on their next page load.')
  }
  const settingsChanged = draftEnabled !== saved.enabled || draftAfterPay !== saved.purchaseAfterPayment

  // ---- derived numbers
  const activeOrders = orders.filter(o => o.status !== 'cancelled')
  const revenue = activeOrders.reduce((s, o) => s + (Number(o.total) || 0), 0)
  const stageMap = funnel?.stages || {}
  const funnelReady = !!funnel
  const stages = [
    { key: 'visitors', label: 'Visitors', n: visits },
    { key: 'view_content', label: 'Viewed a product', n: funnelReady ? (stageMap.view_content || 0) : null },
    { key: 'add_to_cart', label: 'Added to cart', n: funnelReady ? (stageMap.add_to_cart || 0) : null },
    { key: 'initiate_checkout', label: 'Started checkout', n: funnelReady ? (stageMap.initiate_checkout || 0) : null },
    { key: 'orders', label: 'Placed an order', n: orders.length }
  ]
  const firstN = stages[0].n || 0
  let weakest = null
  stages.forEach((s, i) => {
    if (i === 0) return
    const prev = stages[i - 1].n
    const r = pct(s.n, prev)
    if (r !== null && prev >= 10 && (weakest === null || r < weakest.rate)) weakest = { key: s.key, rate: r }
  })

  const rows = new Map()
  ;(funnel?.products || []).forEach(p => {
    rows.set(String(p.product_id), { id: String(p.product_id), views: p.views || 0, carts: p.carts || 0, sold: 0 })
  })
  activeOrders.forEach(o => {
    ;(o.items || []).forEach(it => {
      const id = String(it.id ?? '')
      if (!id) return
      const r = rows.get(id) || { id, views: 0, carts: 0, sold: 0 }
      r.sold += Number(it.qty) || 0
      rows.set(id, r)
    })
  })
  const productRows = Array.from(rows.values())
    .map(r => ({ ...r, name: names[r.id] || r.id }))
    .sort((a, b) => b.views - a.views || b.sold - a.sold)

  const methodMap = new Map()
  activeOrders.forEach(o => {
    const id = o.payment_method || 'unknown'
    const m = methodMap.get(id) || { id, count: 0, total: 0 }
    m.count += 1
    m.total += Number(o.total) || 0
    methodMap.set(id, m)
  })
  const methods = Array.from(methodMap.values()).sort((a, b) => b.count - a.count)

  const insights = buildInsights({
    visitsN: visits, stageMap, ordersCount: orders.length, awaiting, productRows, funnelReady
  })

  const cards = [
    { icon: '👁️', label: 'Visitors', value: visits === null ? '—' : visits.toLocaleString() },
    { icon: '📦', label: 'Orders', value: orders.length.toLocaleString() },
    { icon: '🎯', label: 'Conversion rate', value: pct(orders.length, visits) === null ? '—' : `${((orders.length / Math.max(visits, 1)) * 100).toFixed(1)}%` },
    { icon: '💰', label: 'Revenue (not cancelled)', value: formatPrice(revenue) }
  ]

  return (
    <>
      <div className="admin-header-row">
        <h1>Marketing &amp; Ads</h1>
        <a className="btn btn-outline" href={EVENTS_MANAGER_URL} target="_blank" rel="noopener noreferrer">Open Meta Events Manager</a>
      </div>

      <div className="stats-period-card">
        <div className="stats-period-tabs">
          {PERIODS.map(p => (
            <button key={p.key} className={`stats-period-tab ${periodKey === p.key ? 'active' : ''}`} onClick={() => setPeriodKey(p.key)}>
              {p.label}
            </button>
          ))}
        </div>
        {periodKey === 'custom' && (
          <div className="field-grid-2" style={{ marginTop: 16, maxWidth: 420 }}>
            <div className="field">
              <label htmlFor="mk-from">From</label>
              <input id="mk-from" type="date" value={customStart} onChange={e => setCustomStart(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="mk-to">To</label>
              <input id="mk-to" type="date" value={customEnd} onChange={e => setCustomEnd(e.target.value)} />
            </div>
          </div>
        )}
        <p className="stats-period-label">
          This page shows what shoppers do on <strong>your own site</strong>. Orders and revenue come straight from your orders;
          the steps before an order are counted by the site itself, so ad-blockers don&apos;t hide them.
        </p>
      </div>

      {loadError ? (
        <div className="notice-banner warning">
          <p>Couldn&apos;t load marketing data: {loadError}</p>
          <button onClick={load}>Retry</button>
        </div>
      ) : customIncomplete ? (
        <p className="stats-period-hint">Pick both dates (the end date can&apos;t be before the start date) to see this range.</p>
      ) : loading ? (
        <p style={{ color: 'var(--muted)' }}>Loading…</p>
      ) : (
        <>
          <div className="stats-cards-grid stats-cards-grid-4">
            {cards.map(c => (
              <div key={c.label} className="stats-card">
                <div className="stats-card-icon">{c.icon}</div>
                <p className="stats-card-value">{c.value}</p>
                <p className="stats-card-label">{c.label}</p>
              </div>
            ))}
          </div>

          {!funnelReady && (
            <div className="notice-banner warning">
              <p>
                The shopping-steps counter isn&apos;t set up in Supabase yet{funnelProblem ? ` (${funnelProblem})` : ''}. Run
                <code> oathwear-marketing-setup.sql </code> in the Supabase SQL Editor, then reload this page. Visitors and orders above already work.
              </p>
            </div>
          )}

          <Panel title="🪜 Shopping funnel" hint="Where shoppers drop off between landing on the site and placing an order.">
            {stages.map((s, i) => {
              const prev = i > 0 ? stages[i - 1].n : null
              const rate = i > 0 ? pct(s.n, prev) : null
              const width = s.n !== null && firstN > 0 ? Math.max(2, Math.min(100, (s.n / firstN) * 100)) : 0
              const isWeakest = weakest && weakest.key === s.key
              return (
                <div key={s.key} style={{ marginBottom: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', fontSize: 13.5, marginBottom: 5 }}>
                    <span>{s.label}{isWeakest ? <span style={{ color: 'var(--danger)', marginLeft: 8, fontSize: 12 }}>← biggest drop-off</span> : null}</span>
                    <span style={{ fontFamily: 'var(--mono)', fontSize: 12 }}>
                      {s.n === null ? '—' : s.n.toLocaleString()}
                      {i > 0 && rate !== null && <span style={{ color: 'var(--muted)', marginLeft: 10 }}>{rate}% of previous step</span>}
                    </span>
                  </div>
                  <div style={{ background: 'var(--surface)', height: 10 }}>
                    <div style={{ width: `${width}%`, height: '100%', background: isWeakest ? 'var(--danger)' : 'var(--accent-strong)' }} />
                  </div>
                </div>
              )
            })}
            <p style={{ color: 'var(--muted)', fontSize: 12, marginTop: 8 }}>
              Counts are people (browser sessions), not clicks. Step counts only start from the day the funnel counter was installed.
            </p>
          </Panel>

          <Panel title="💡 What to look at">
            {insights.map((x, i) => (
              <div key={i} className={`notice-banner ${x.tone === 'warn' ? 'warning' : ''}`} style={{ marginBottom: 10 }}>
                <p>{x.text}</p>
              </div>
            ))}
          </Panel>

          {awaiting.count > 0 && (
            <Panel title="⏳ Transfer orders waiting for payment confirmation" hint="Orders paid by e-wallet / InstaPay that are still in 'confirmed'. Check the customer's screenshot, then move them forward.">
              <div className="admin-table-scroll">
                <table className="admin-table">
                  <thead><tr><th>Order #</th><th>Placed</th><th>Total</th></tr></thead>
                  <tbody>
                    {awaiting.list.map(o => (
                      <tr key={o.id}>
                        <td className="mono">{o.order_number}</td>
                        <td>{new Date(o.created_at).toLocaleString('en-GB')}</td>
                        <td>{formatPrice(o.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p style={{ marginTop: 12 }}><Link to="/admin/orders" className="btn-line">Open Orders</Link></p>
            </Panel>
          )}

          <Panel title="🛍️ Products: viewed vs added vs sold" hint="Top 10 by views in this period. A product people open but never add to the cart usually has a price, photo or size problem.">
            {productRows.length === 0 ? (
              <p className="stats-empty">No product activity in this period yet.</p>
            ) : (
              <div className="admin-table-scroll">
                <table className="admin-table">
                  <thead><tr><th>Product</th><th>Viewed</th><th>Added to cart</th><th>View → cart</th><th>Sold</th></tr></thead>
                  <tbody>
                    {productRows.slice(0, 10).map(p => (
                      <tr key={p.id}>
                        <td>{p.name}</td>
                        <td>{p.views}</td>
                        <td>{p.carts}</td>
                        <td>{pct(p.carts, p.views) === null ? '—' : `${pct(p.carts, p.views)}%`}</td>
                        <td>{p.sold}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <Panel title="💳 Orders by payment method">
            {methods.length === 0 ? (
              <p className="stats-empty">No orders in this period.</p>
            ) : (
              <div className="stats-method-list">
                {methods.map(m => (
                  <div key={m.id} className="stats-method-row">
                    <span>{paymentMethodLabel(m.id)}</span>
                    <span className="stats-method-count">{m.count} • {formatPrice(m.total)}</span>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel title="🩺 Meta Pixel health" hint="Quick checks for the ad-tracking code. The real test is Meta's Test Events tab.">
            <div className="stats-method-list">
              <div className="stats-method-row">
                <span>Pixel ID</span><span className="stats-method-count mono">{PIXEL_ID}</span>
              </div>
              <div className="stats-method-row">
                <span>Pixel script in this browser</span>
                <span className="stats-method-count">
                  {pixelDetected === null ? 'Checking…' : pixelDetected ? '✅ Loaded' : "⚠️ Not detected here (an ad-blocker may hide it — confirm with the Meta Pixel Helper extension)"}
                </span>
              </div>
              <div className="stats-method-row">
                <span>Sending events to Meta</span>
                <span className="stats-method-count">{saved.enabled ? '▶️ On' : '⏸️ Paused from the settings below — nothing is sent'}</span>
              </div>
              <div className="stats-method-row">
                <span>Purchase is reported</span>
                <span className="stats-method-count">{saved.purchaseAfterPayment ? 'Cash: at order · Transfer: after you confirm payment' : 'At the moment the order is placed (all payment methods)'}</span>
              </div>
              <div className="stats-method-row">
                <span>Tracking on this device</span>
                <span className="stats-method-count">{internal ? '⏸️ Off — your own visits and test orders are ignored' : '▶️ On — your visits here would be counted'}</span>
              </div>
            </div>
            <button className="btn-line" style={{ marginTop: 14 }} onClick={toggleInternal}>
              {internal ? 'Turn tracking on for this device' : 'Turn tracking off for this device'}
            </button>
            <p style={{ color: 'var(--muted)', fontSize: 12, marginTop: 10 }}>
              Signing in as admin on the storefront switches tracking off for that device automatically. To test as a real customer, turn it on here,
              or open the site with <code>?pixel=on</code> while signed out.
            </p>
          </Panel>

          <Panel title="⚙️ Tracking settings" hint="Change how the site talks to Facebook without redeploying. Takes effect for shoppers on their next page load.">
            <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 16, cursor: 'pointer' }}>
              <input type="checkbox" checked={draftEnabled} onChange={e => setDraftEnabled(e.target.checked)} style={{ marginTop: 4 }} />
              <span>
                <strong>Send events to the Meta Pixel</strong>
                <span style={{ display: 'block', color: 'var(--muted)', fontSize: 12.5 }}>
                  Untick to pause all ad tracking (for example while testing). The funnel on this page keeps counting either way.
                </span>
              </span>
            </label>

            <p style={{ fontWeight: 600, margin: '0 0 8px' }}>When is an order reported as a Purchase?</p>
            <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 10, cursor: 'pointer' }}>
              <input type="radio" name="purchase-timing" checked={!draftAfterPay} onChange={() => setDraftAfterPay(false)} style={{ marginTop: 4 }} />
              <span>
                When the order is placed (all payment methods)
                <span style={{ display: 'block', color: 'var(--muted)', fontSize: 12.5 }}>Simplest. Transfer orders that never get paid are still counted.</span>
              </span>
            </label>
            <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 14, cursor: 'pointer' }}>
              <input type="radio" name="purchase-timing" checked={draftAfterPay} onChange={() => setDraftAfterPay(true)} style={{ marginTop: 4 }} />
              <span>
                Cash on delivery: when placed · Transfers: after I confirm the payment
                <span style={{ display: 'block', color: 'var(--danger)', fontSize: 12.5 }}>
                  Only choose this after the Supabase function from the setup guide (supabase/NOTES-AR.md, section 2) is deployed. Without it, transfer orders will never count as a Purchase.
                </span>
              </span>
            </label>

            <button className="btn btn-primary" onClick={saveSettings} disabled={!settingsChanged || savingSettings}>
              {savingSettings ? 'Saving…' : 'Save settings'}
            </button>
          </Panel>

          <Panel title="📖 What your site tells Facebook">
            <div className="admin-table-scroll">
              <table className="admin-table">
                <thead><tr><th>Event</th><th>Sent when</th></tr></thead>
                <tbody>
                  <tr><td className="mono">PageView</td><td>A shopper opens or moves to any storefront page (admin pages are not tracked).</td></tr>
                  <tr><td className="mono">ViewContent</td><td>A shopper opens a product page.</td></tr>
                  <tr><td className="mono">AddToCart</td><td>An item is added from a product page, a product card, or Buy Now.</td></tr>
                  <tr><td className="mono">InitiateCheckout</td><td>A shopper with items in the cart opens the checkout page.</td></tr>
                  <tr><td className="mono">Purchase</td><td>An order is placed (see &ldquo;Purchase is reported&rdquo; above). Sent once per order.</td></tr>
                  {saved.purchaseAfterPayment && <tr><td className="mono">OrderAwaitingPayment</td><td>A transfer order is placed and still needs its payment confirmed.</td></tr>}
                </tbody>
              </table>
            </div>
          </Panel>

          <Panel title="🚀 When you start running ads">
            <ol style={{ margin: 0, paddingLeft: 20, lineHeight: 1.9, fontSize: 14 }}>
              <li>Open Events Manager → Test Events and confirm all five events above show up.</li>
              <li>Create audiences: everyone who visited (30 days); people who added to cart but did not buy (14 days); people who bought (180 days).</li>
              <li>Run a Sales campaign. Facebook learns best after roughly 50 purchases a week, so don&apos;t judge results from a few days.</li>
              <li>Come back here weekly: if the biggest drop-off is the same step again and again, fix that step before spending more on ads.</li>
            </ol>
          </Panel>
        </>
      )}
    </>
  )
}
