import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { useUI } from '../../context/UIContext'

function whatsAppLink(phone, productName, color, size) {
  const digits = phone.replace(/\D/g, '')
  if (!digits) return null
  const international =
    digits.startsWith('20') && digits.length === 12 ? digits
    : digits.startsWith('0') && digits.length === 11 ? `20${digits.slice(1)}`
    : digits.replace(/^00/, '')
  const text = encodeURIComponent(`Hi! Good news — ${productName} (${color} / ${size}) is back in stock.`)
  return `https://wa.me/${international}?text=${text}`
}

export default function AdminStockNotifications() {
  const { showToast } = useUI()
  const [requests, setRequests] = useState([])
  const [stockByProduct, setStockByProduct] = useState({}) // product_id -> variants
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [updatingId, setUpdatingId] = useState(null)

  async function load() {
    setLoading(true)
    setError(null)
    const [reqRes, stockRes] = await Promise.all([
      supabase.from('stock_notifications').select('*').eq('notified', false).order('created_at', { ascending: true }),
      // Current stock for every color/size, so this page can show
      // whether an item people are waiting on is actually back yet —
      // without this, "mark notified" was a guess based on remembering
      // what you last restocked, not something the page could confirm.
      supabase.from('products').select('id, variants')
    ])
    if (reqRes.error) setError(reqRes.error.message)
    else setRequests(reqRes.data)
    if (stockRes.data) {
      setStockByProduct(Object.fromEntries(stockRes.data.map(p => [p.id, p.variants || {}])))
    }
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  function currentStock(productId, color, size) {
    const n = Number(stockByProduct[productId]?.[color]?.[size])
    return Number.isFinite(n) ? n : null
  }

  async function markNotified(id) {
    setUpdatingId(id)
    const { error: updateError } = await supabase
      .from('stock_notifications')
      .update({ notified: true })
      .eq('id', id)
    setUpdatingId(null)
    if (updateError) {
      showToast(`Couldn't update this request: ${updateError.message}`)
      return
    }
    setRequests(prev => prev.filter(r => r.id !== id))
    showToast('Marked notified')
  }

  // Grouped so the admin can see at a glance which product/color/size
  // combos have the most people waiting — worth prioritizing restock on
  // — without losing each individual phone number underneath.
  const groups = {}
  requests.forEach(r => {
    const key = `${r.product_id}__${r.color}__${r.size}`
    if (!groups[key]) groups[key] = { product_name: r.product_name, color: r.color, size: r.size, items: [] }
    groups[key].items.push(r)
  })
  const groupList = Object.values(groups).sort((a, b) => b.items.length - a.items.length)

  return (
    <>
      <div className="admin-header-row">
        <h1>Restock Requests</h1>
      </div>
      <p style={{ color: 'var(--muted)', fontSize: 13.5, marginTop: -16, marginBottom: 28 }}>
        Customers who asked to be notified when an out-of-stock size comes back.
        Message them on WhatsApp once it's restocked, then mark the request as done.
      </p>

      {error && (
        <div className="notice-banner warning" style={{ marginBottom: 20 }}>
          <p>Couldn't load restock requests: {error}</p>
          <button onClick={load}>Retry</button>
        </div>
      )}

      {loading ? (
        <p style={{ color: 'var(--muted)' }}>Loading…</p>
      ) : requests.length === 0 ? (
        <p style={{ color: 'var(--muted)' }}>No pending requests — nobody's currently waiting on a restock.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          {groupList.map(g => {
            const stock = currentStock(g.items[0].product_id, g.color, g.size)
            return (
            <div key={`${g.product_name}-${g.color}-${g.size}`} className="stats-panel">
              <h2 style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
                <span>
                  {g.product_name}
                  {stock === null ? null : stock > 0 ? (
                    <span className="stats-status-pill delivered" style={{ marginLeft: 10 }}>{stock} in stock now</span>
                  ) : (
                    <span className="stats-status-pill cancelled" style={{ marginLeft: 10 }}>Still out of stock</span>
                  )}
                </span>
                <span style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--muted)', fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>
                  {g.color} / {g.size} — {g.items.length} {g.items.length === 1 ? 'person' : 'people'} waiting
                </span>
              </h2>
              <div className="admin-table-scroll">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Phone</th>
                      <th>Requested</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.items.map(r => {
                      const link = whatsAppLink(r.phone, r.product_name, r.color, r.size)
                      return (
                        <tr key={r.id}>
                          <td className="mono">{r.phone}</td>
                          <td style={{ color: 'var(--muted)' }}>{new Date(r.created_at).toLocaleDateString()}</td>
                          <td>
                            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                              {link && (
                                <a className="btn-line" style={{ fontSize: 11.5, padding: '6px 12px' }} href={link} target="_blank" rel="noopener noreferrer">
                                  Message on WhatsApp
                                </a>
                              )}
                              <button
                                className="btn-line"
                                style={{ fontSize: 11.5, padding: '6px 12px' }}
                                disabled={updatingId === r.id}
                                onClick={() => markNotified(r.id)}
                              >
                                {updatingId === r.id ? 'Saving…' : 'Mark Notified'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            )
          })}
        </div>
      )}
    </>
  )
}