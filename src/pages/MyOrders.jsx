import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabaseClient'
import { paymentMethodLabel } from '../data/payment'
import { formatPrice } from '../lib/currency'
import BackButton from '../components/BackButton'
import OrderProgress from '../components/OrderProgress'

// This is what Login/Register's "Sign in to manage orders, addresses,
// and your wishlist" was actually promising — the orders table already
// had an RLS policy scoping SELECT to `auth.uid() = user_id`, but
// nothing in the app ever queried it from the customer's side, so an
// account holder had no way to see their own past orders anywhere.
export default function MyOrders() {
  const { user, loading: authLoading } = useAuth()
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [expandedId, setExpandedId] = useState(null)

  useEffect(() => {
    if (!user) { setLoading(false); return }
    let cancelled = false
    async function load() {
      setLoading(true)
      setError(null)
      // No .eq('user_id', ...) needed — RLS already restricts this to
      // the signed-in customer's own rows; being explicit here would
      // only duplicate a rule the database already enforces.
      const { data, error: fetchError } = await supabase
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false })
      if (cancelled) return
      if (fetchError) setError(fetchError.message)
      else setOrders(data || [])
      setLoading(false)
    }
    load()
    return () => { cancelled = true }
  }, [user])

  if (authLoading) {
    return <div className="page-loading">Loading…</div>
  }

  if (!user) {
    return (
      <div className="auth-wrap">
        <BackButton fallback="/" />
        <h1>Sign in to see your orders.</h1>
        <p className="sub">Every order placed while signed in shows up here — order number, items, status, and totals.</p>
        <Link to="/login" className="btn btn-primary btn-block">Sign In</Link>
      </div>
    )
  }

  return (
    <div className="wrap section" style={{ maxWidth: 760 }}>
      <BackButton fallback="/" />
      <span className="eyebrow">Your Account</span>
      <h1 style={{ fontFamily: 'var(--display)', fontSize: 34, fontWeight: 500, margin: '14px 0 34px' }}>My Orders</h1>

      {error ? (
        <div className="notice-banner warning">
          <p>Couldn't load your orders: {error}</p>
        </div>
      ) : loading ? (
        <p style={{ color: 'var(--muted)' }}>Loading…</p>
      ) : orders.length === 0 ? (
        <div className="empty-state">
          <h2>No orders yet</h2>
          <p>Once you place an order while signed in, it'll show up here.</p>
          <Link to="/shop" className="btn btn-primary">Shop Sets</Link>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {orders.map(o => {
            const isOpen = expandedId === o.id
            return (
              <div key={o.id} className="order-box" style={{ margin: 0 }}>
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? null : o.id)}
                  style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, flexWrap: 'wrap', textAlign: 'left' }}
                >
                  <div>
                    <div className="mono" style={{ fontSize: 13, marginBottom: 4 }}>{o.order_number}</div>
                    <div style={{ color: 'var(--muted)', fontSize: 12.5 }}>
                      {new Date(o.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
                      {' · '}{o.items?.length || 0} item{o.items?.length === 1 ? '' : 's'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <span className={`stats-status-pill ${o.status === 'delivered' ? 'delivered' : o.status === 'cancelled' ? 'cancelled' : 'processing'}`}>
                      {o.status}
                    </span>
                    <b className="mono">{formatPrice(o.total)}</b>
                  </div>
                </button>

                {isOpen && (
                  <div style={{ marginTop: 20, paddingTop: 20, borderTop: '1px solid var(--border)' }}>
                    <div className="order-box-items">
                      {(o.items || []).map((item, i) => (
                        <div className="summary-row" key={i}>
                          <span>{item.name} ({item.color}/{item.size}) — {item.qty}</span>
                          <span>{formatPrice(item.price * item.qty)}</span>
                        </div>
                      ))}
                    </div>
                    <div className="summary-row"><span>Subtotal</span><span>{formatPrice(o.subtotal)}</span></div>
                    <div className="summary-row"><span>Shipping</span><span>{formatPrice(o.shipping)}</span></div>
                    {o.discount > 0 && <div className="summary-row"><span>Discount</span><span>-{formatPrice(o.discount)}</span></div>}
                    <div className="summary-row total"><span>Total</span><span>{formatPrice(o.total)}</span></div>
                    <div className="summary-row"><span>Payment</span><span>{paymentMethodLabel(o.payment_method)}</span></div>
                    <div className="summary-row"><span>Shipping To</span><span>{o.shipping_address}</span></div>

                    <OrderProgress status={o.status} />

                    <div style={{ display: 'flex', gap: 12, marginTop: 20, flexWrap: 'wrap' }}>
                      <Link to="/track-order" className="btn-line">Track This Order</Link>
                      {o.status === 'delivered' && (
                        <Link to="/leave-review" className="btn-line">Leave a Review</Link>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}