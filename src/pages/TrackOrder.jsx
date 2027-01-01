import { useEffect, useRef, useState } from 'react'
import { cleanPhone } from '../lib/phone'
import { Link, useLocation } from 'react-router-dom'
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient'
import { formatPrice } from '../lib/currency'
import { paymentMethodLabel } from '../data/payment'
import BackButton from '../components/BackButton'
import OrderProgress from '../components/OrderProgress'
import EditableText from '../components/EditableText'
import { BRAND_WHATSAPP } from '../data/brandLinks'
import { FaWhatsapp } from 'react-icons/fa'

// The last order placed or looked up on this device, so a returning
// customer doesn't have to dig the order number out of an email or chat.
const LAST_ORDER_KEY = 'oathwear_last_order'
function readLastOrder() {
  try {
    const raw = JSON.parse(localStorage.getItem(LAST_ORDER_KEY) || 'null')
    return raw?.orderNumber && raw?.phone ? raw : null
  } catch {
    return null
  }
}

export default function TrackOrder() {
  const { state } = useLocation()
  // Arriving from the order-confirmation page: look the order up right
  // away. Otherwise just pre-fill the last known order (no auto-search, so
  // a shared device never shows someone's address without them asking).
  const fromConfirmation = state?.orderNumber && state?.phone ? state : null
  const initial = fromConfirmation || readLastOrder()
  const [orderNumber, setOrderNumber] = useState(initial?.orderNumber || '')
  const [phone, setPhone] = useState(initial?.phone || '')
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState('')
  const [order, setOrder] = useState(null)

  async function search(rawOrderNumber, rawPhone) {
    const number = rawOrderNumber.trim().toUpperCase()
    const phoneValue = rawPhone.trim()
    if (!number || !phoneValue) {
      setError('Enter both your order number and phone number.')
      return
    }
    setSearching(true)
    setError('')
    setOrder(null)

    if (!isSupabaseConfigured) {
      setSearching(false)
      setError("Tracking isn't available in this demo.")
      return
    }

    // Try the cleaned-up number first (what checkout stores now), then exactly
    // what was typed — orders placed before the clean-up were stored as typed.
    const candidates = [...new Set([cleanPhone(phoneValue), phoneValue])].filter(Boolean)
    let found = null
    let networkProblem = false
    try {
      for (const candidate of candidates) {
        const { data, error: rpcError } = await supabase.rpc('track_order', {
          p_order_number: number,
          p_phone: candidate
        })
        if (rpcError) {
          if (/fetch|network/i.test(rpcError.message || '')) networkProblem = true
          continue
        }
        found = Array.isArray(data) ? data[0] : data
        if (found) break
      }
    } catch {
      networkProblem = true
    }
    setSearching(false)

    if (!found) {
      setError(networkProblem
        ? "We couldn't reach the server. Check your connection and try again."
        : "We couldn't find an order matching that number and phone. Double-check both and try again.")
      return
    }
    setOrder(found)
    try { localStorage.setItem(LAST_ORDER_KEY, JSON.stringify({ orderNumber: number, phone: phoneValue })) } catch { /* storage unavailable */ }
  }

  function handleSubmit(e) {
    e.preventDefault()
    search(orderNumber, phone)
  }

  const autoSearched = useRef(false)
  useEffect(() => {
    if (autoSearched.current || !fromConfirmation) return
    autoSearched.current = true
    search(fromConfirmation.orderNumber, fromConfirmation.phone)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="wrap review-form-wrap">
      <BackButton fallback="/" />
      <div className="review-form-head">
        <span className="eyebrow"><EditableText id="track_eyebrow" fallback="OATHWEAR / Order Tracking" /></span>
        <h1><EditableText id="track_title" fallback="Where's my order?" /></h1>
        <p><EditableText id="track_sub" fallback="Enter your order number and the phone number you checked out with." /></p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="review-form">
        <div className="field">
          <label htmlFor="tk-order">Order Number</label>
          <input id="tk-order" value={orderNumber} onChange={e => setOrderNumber(e.target.value)} placeholder="OW-K3F9A2-482" />
        </div>
        <div className="field">
          <label htmlFor="tk-phone">Phone Number</label>
          <input id="tk-phone" type="tel" inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="01xxxxxxxxx" />
        </div>
        {error && <div className="field-error">{error}</div>}
        <button className="btn btn-primary" disabled={searching} aria-busy={searching}>
          {searching ? 'Searching…' : 'Track Order'}
        </button>
      </form>

      {order && (
        <div className="order-box" style={{ marginTop: 40 }}>
          <div className="summary-row"><span>Order Number</span><span className="mono">{order.order_number}</span></div>
          <div className="summary-row"><span>Placed On</span><span>{new Date(order.created_at).toLocaleDateString('en-GB')}</span></div>
          <div className="summary-row"><span>Shipping To</span><span>{order.shipping_address}</span></div>
          <div className="summary-row"><span>Payment</span><span>{paymentMethodLabel(order.payment_method)}</span></div>
          {order.discount > 0 && <div className="summary-row"><span>Discount</span><span>−{formatPrice(order.discount)}</span></div>}
          <div className="summary-row total"><span>Total</span><span>{formatPrice(order.total)}</span></div>

          <OrderProgress status={order.status} />

          <h3 style={{ marginTop: 30, marginBottom: 14 }}>Items</h3>
          {(order.items || []).map((item, i) => (
            <div className="summary-row" key={i}>
              <span>{item.name} ({item.color}/{item.size}) × {item.qty}</span>
              <span>{formatPrice(item.price * item.qty)}</span>
            </div>
          ))}

          <a
            href={`${BRAND_WHATSAPP}?text=${encodeURIComponent(`Hi OATHWEAR, I'd like to ask about my order ${order.order_number}.`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn whatsapp-cta"
            style={{ marginTop: 24 }}
          >
            <FaWhatsapp /> Ask about this order on WhatsApp
          </a>
        </div>
      )}

      <div style={{ marginTop: 32 }}>
        <Link to="/shop" className="btn btn-outline">Continue Shopping</Link>
      </div>
    </div>
  )
}
