import { Fragment, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { paymentMethodLabel } from '../../data/payment'
import { formatPrice } from '../../lib/currency'
import { useUI } from '../../context/UIContext'
import { FaWhatsapp } from 'react-icons/fa'

const STATUSES = ['confirmed', 'processing', 'shipped', 'delivered', 'cancelled']
const FILTER_TABS = ['all', ...STATUSES]

// Local Egyptian numbers (typed with just a leading 0, no country code)
// are the common case for this store, normalized the same way as
// data/brandLinks.js. Anything that doesn't match that shape is assumed
// to already include its own country code ? e.g. a customer who
// registered from outside Egypt ? and is used as typed rather than
// rejected. This is a best-effort link builder, not a phone validator,
// so every order with any phone number on it gets a WhatsApp button.
function customerWhatsAppLink(phone, orderNumber) {
  if (!phone) return null
  const digits = phone.replace(/\D/g, '')
  if (!digits) return null
  const international =
    digits.startsWith('20') && digits.length === 12 ? digits
    : digits.startsWith('0') && digits.length === 11 ? `20${digits.slice(1)}`
    : digits.replace(/^00/, '')
  const text = encodeURIComponent(`Hi, this is OATHWEAR — following up on your order ${orderNumber}.`)
  return `https://wa.me/${international}?text=${text}`
}

export default function AdminOrders() {
  const { showToast } = useUI()
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [updatingId, setUpdatingId] = useState(null)
  const [expandedId, setExpandedId] = useState(null)
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [pendingCancel, setPendingCancel] = useState(null) // order awaiting confirmation
  const [pendingDelete, setPendingDelete] = useState(null)
  const [deletingId, setDeletingId] = useState(null)

  async function load() {
    setLoading(true)
    setError(null)
    // Capped, not unlimited ? without this, every admin page load
    // eventually re-downloads the store's entire order history as it
    // grows over months, which gets slower and costs bandwidth for no
    // benefit (day-to-day admin work is about recent orders). Older
    // orders are never gone ? this is a display limit, not a delete.
    const { data, error: fetchError } = await supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(200)
    if (fetchError) setError(fetchError.message)
    else setOrders(data)
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  // Client-side filtering is fine at the current 200-order cap ? this
  // avoids a round-trip to the server for every keystroke/tab click,
  // and the whole page's worth of orders is already in memory anyway.
  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase()
    return orders.filter(o => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false
      if (!q) return true
      return (
        o.order_number?.toLowerCase().includes(q) ||
        o.email?.toLowerCase().includes(q) ||
        o.phone?.toLowerCase().includes(q)
      )
    })
  }, [orders, statusFilter, search])

  const statusCounts = useMemo(() => {
    const counts = { all: orders.length }
    STATUSES.forEach(s => { counts[s] = orders.filter(o => o.status === s).length })
    return counts
  }, [orders])

  // Goes through the set_order_status RPC rather than a plain table
  // update. This matters specifically for the cancelled <-> not-cancelled
  // transition: moving OUT of cancelled has to re-deduct stock (the same
  // atomic, race-safe way place_order does), or a corrected "oops, wrong
  // order" un-cancel would silently leave those units marked available
  // while still promised to this order ? sellable twice. A plain update
  // has no way to do that; only the RPC does.
  async function applyStatusChange(order, status) {
    setUpdatingId(order.id)
    const { data, error: updateError } = await supabase.rpc('set_order_status', {
      p_order_id: order.id,
      p_new_status: status
    })
    setUpdatingId(null)
    if (updateError) {
      const match = /insufficient_stock:([^:]+):([^:]+):([^:]+)/.exec(updateError.message || '')
      showToast(
        match
          ? `Can't reactivate ? ${match[2]} / ${match[3]} no longer has enough stock`
          : `Couldn't update this order: ${updateError.message}`
      )
      return
    }
    setOrders(prev => prev.map(o => o.id === order.id ? { ...o, status: data?.status ?? status } : o))
    showToast(`Order ${order.order_number} marked ${status}`)
  }

  // Cancelling isn't reversible without also risking a restock conflict
  // (see the RPC comment above), and it's one click away in a plain
  // <select> ? a misclick here has real consequences (stock gets
  // released back to sellable). Every other status change applies
  // immediately; only this one pauses for a confirmation first.
  function handleStatusChange(order, status) {
    if (status === 'cancelled' && order.status !== 'cancelled') {
      setPendingCancel({ order, status })
      return
    }
    applyStatusChange(order, status)
  }

  function confirmCancel() {
    if (pendingCancel) applyStatusChange(pendingCancel.order, pendingCancel.status)
    setPendingCancel(null)
  }

  // Only ever offered for 'cancelled' or 'delivered' orders — the two
  // states where the stock question is already settled (cancelled: the
  // trigger already gave it back; delivered: it was legitimately sold).
  // An active order (confirmed/processing/shipped) is still holding
  // decremented stock that nothing would ever return if the row just
  // vanished — deleting one of those directly, with no cancel step
  // first, would quietly leak stock forever with no order left to
  // explain where it went.
  function canDelete(order) {
    return order.status === 'cancelled' || order.status === 'delivered'
  }

  async function confirmDelete() {
    const order = pendingDelete
    setPendingDelete(null)
    if (!order) return
    setDeletingId(order.id)
    const { error: deleteError } = await supabase.from('orders').delete().eq('id', order.id)
    setDeletingId(null)
    if (deleteError) {
      showToast(`Couldn't delete this order: ${deleteError.message}`)
      return
    }
    setOrders(prev => prev.filter(o => o.id !== order.id))
    showToast(`Order ${order.order_number} deleted`)
  }

  return (
    <>
      <div className="admin-header-row">
        <h1>Orders</h1>
      </div>

      {error && (
        <div className="notice-banner warning" style={{ marginBottom: 20 }}>
          <p>Couldn't load orders: {error}</p>
          <button onClick={load}>Retry</button>
        </div>
      )}

      {pendingCancel && (
        <div className="notice-banner warning" style={{ marginBottom: 20 }}>
          <p>Cancel order <b>{pendingCancel.order.order_number}</b>? This releases its items back into stock — undo it later only if you're sure nothing else has since sold out.</p>
          <button onClick={confirmCancel}>Yes, cancel it</button>
          <button className="notice-close" onClick={() => setPendingCancel(null)} aria-label="Keep this order">Never mind</button>
        </div>
      )}

      {pendingDelete && (
        <div className="notice-banner error" style={{ marginBottom: 20 }}>
          <p>Permanently delete order <b>{pendingDelete.order_number}</b>? This can't be undone — the order disappears completely, not just its status.</p>
          <button onClick={confirmDelete}>Yes, delete it</button>
          <button className="notice-close" onClick={() => setPendingDelete(null)} aria-label="Keep this order">Never mind</button>
        </div>
      )}

      {!loading && orders.length > 0 && (
        <div className="admin-order-toolbar">
          <div className="admin-review-tabs">
            {FILTER_TABS.map(s => (
              <button
                key={s}
                className={`admin-review-tab ${statusFilter === s ? 'active' : ''}`}
                onClick={() => setStatusFilter(s)}
              >
                {s === 'all' ? 'All' : s} ({statusCounts[s] ?? 0})
              </button>
            ))}
          </div>
          <input
            type="search"
            className="stats-search-input"
            placeholder="Search order #, email, or phone…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
      )}

      {loading ? (
        <p style={{ color: 'var(--muted)' }}>Loading…</p>
      ) : orders.length === 0 ? (
        <p style={{ color: 'var(--muted)' }}>No orders yet.</p>
      ) : filteredOrders.length === 0 ? (
        <p style={{ color: 'var(--muted)' }}>No orders match this filter.</p>
      ) : (
        <div className="admin-table-scroll">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Order #</th>
              <th>Customer</th>
              <th>Payment</th>
              <th>Total</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filteredOrders.map(o => {
              const waLink = customerWhatsAppLink(o.phone, o.order_number)
              const needsVerification = o.payment_method !== 'cod' && o.status !== 'cancelled'
              return (
              <Fragment key={o.id}>
                <tr>
                  <td className="mono">{o.order_number}</td>
                  <td>{o.email || o.phone}{o.email && o.phone ? <div style={{ color: 'var(--muted)', fontSize: 11.5 }}>{o.phone}</div> : null}</td>
                  <td>
                    {paymentMethodLabel(o.payment_method)}
                    {needsVerification && <span className="admin-verify-badge" title="Manual transfer — check the WhatsApp screenshot before shipping">⚠️ verify</span>}
                  </td>
                  <td>{formatPrice(o.total)}</td>
                  <td>
                    <select
                      className="status-select"
                      value={o.status}
                      disabled={updatingId === o.id}
                      onChange={e => handleStatusChange(o, e.target.value)}
                    >
                      {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, justifyContent: 'flex-end' }}>
                      {waLink && (
                        <a
                          href={waLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="admin-order-whatsapp"
                          aria-label={`Message ${o.email || o.phone} on WhatsApp about this order`}
                          title="Message customer on WhatsApp"
                        >
                          <FaWhatsapp />
                        </a>
                      )}
                      <button onClick={() => setExpandedId(expandedId === o.id ? null : o.id)} style={{ fontFamily: 'var(--mono)', fontSize: 11.5, color: 'var(--accent-strong)', textDecoration: 'underline', textUnderlineOffset: 3 }}>
                        {expandedId === o.id ? 'Hide' : 'Details'}
                      </button>
                      {canDelete(o) ? (
                        <button
                          onClick={() => setPendingDelete(o)}
                          disabled={deletingId === o.id}
                          style={{ fontFamily: 'var(--mono)', fontSize: 11.5, color: 'var(--danger)', textDecoration: 'underline', textUnderlineOffset: 3 }}
                        >
                          {deletingId === o.id ? 'Deleting…' : 'Delete'}
                        </button>
                      ) : (
                        <span
                          style={{ fontFamily: 'var(--mono)', fontSize: 11.5, color: 'var(--muted)', opacity: .5, cursor: 'not-allowed' }}
                          title="Cancel this order first — that safely returns its stock — then it can be deleted"
                        >
                          Delete
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
                {expandedId === o.id && (
                  <tr>
                    <td colSpan={6} style={{ background: 'var(--surface)' }}>
                      <div className="admin-order-details">
                        <div className="admin-order-details-col">
                          <h4>Shipping</h4>
                          <p>{o.shipping_address}</p>
                          {o.payment_reference && (
                            <>
                              <h4>Payment</h4>
                              <p>Customer says they sent <b>{formatPrice(Number(o.payment_reference) || 0)}</b> — verify against their WhatsApp screenshot before shipping.</p>
                            </>
                          )}
                          {waLink && (
                            <a href={waLink} target="_blank" rel="noopener noreferrer" className="btn whatsapp-cta" style={{ marginTop: 6 }}>
                              <FaWhatsapp /> Message Customer
                            </a>
                          )}
                        </div>
                        <div className="admin-order-details-col">
                          <h4>Items</h4>
                          <table style={{ width: '100%' }}>
                            <tbody>
                              {(o.items || []).map((item, i) => (
                                <tr key={i}>
                                  <td style={{ padding: '4px 0', color: 'var(--foreground)', fontSize: 12.5 }}>{item.name} ? {item.color} / {item.size} ? {item.qty}</td>
                                  <td style={{ padding: '4px 0', textAlign: 'right', color: 'var(--muted)', fontSize: 12.5 }}>{formatPrice(item.price * item.qty)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          <div className="admin-order-totals">
                            {o.subtotal != null && <div><span>Subtotal</span><span>{formatPrice(o.subtotal)}</span></div>}
                            {o.shipping != null && <div><span>Shipping</span><span>{formatPrice(o.shipping)}</span></div>}
                            {o.discount > 0 && <div><span>Discount{o.coupon_code ? ` (${o.coupon_code})` : ''}</span><span>-{formatPrice(o.discount)}</span></div>}
                            <div className="total"><span>Total</span><span>{formatPrice(o.total)}</span></div>
                          </div>
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
              )
            })}
          </tbody>
        </table>
        </div>
      )}
    </>
  )
}
