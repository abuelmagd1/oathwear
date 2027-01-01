import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { trackOrderPlaced } from '../lib/pixel'
import { CheckIcon } from '../components/Icons'
import { paymentMethodLabel } from '../data/payment'
import { BRAND_WHATSAPP } from '../data/brandLinks'
import { formatPrice } from '../lib/currency'
import OrderProgress from '../components/OrderProgress'
import { FaWhatsapp } from 'react-icons/fa'

const CONFIRM_KEY = 'ow_last_confirmation'
const LAST_ORDER_KEY = 'oathwear_last_order'

function readJSON(storage, key) {
  try { return JSON.parse(storage.getItem(key) || 'null') } catch { return null }
}

export default function OrderConfirmation() {
  const { state } = useLocation()
  // Falls back to the copy kept for this browser session, so refreshing the
  // page (or coming back to it from another tab) doesn't lose the receipt.
  const order = state?.order ?? readJSON(sessionStorage, CONFIRM_KEY)
  const lastOrder = readJSON(localStorage, LAST_ORDER_KEY)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!state?.order) return
    try {
      sessionStorage.setItem(CONFIRM_KEY, JSON.stringify(state.order))
      localStorage.setItem(LAST_ORDER_KEY, JSON.stringify({ orderNumber: state.order.orderNumber, phone: state.order.phone }))
    } catch { /* storage unavailable */ }
  }, [state?.order])

  async function copyOrderNumber() {
    try {
      await navigator.clipboard.writeText(order.orderNumber)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch { /* clipboard blocked: the number is still on screen */ }
  }

  // Meta Pixel: report each order's Purchase once, even if this page is
  // re-rendered or the tab is refreshed (the guard lives in sessionStorage).
  useEffect(() => {
    if (!order?.orderNumber) return
    const key = 'ow_pixel_purchase_' + order.orderNumber
    try {
      if (sessionStorage.getItem(key)) return
      sessionStorage.setItem(key, '1')
    } catch { /* storage unavailable: fall through and track */ }
    trackOrderPlaced(order)
  }, [order?.orderNumber])

  if (!order) {
    return (
      <div className="wrap confirmation-wrap">
        <h1>Order details aren't available here anymore</h1>
        <p>This confirmation page only keeps your order details for the current browser session — opening the link later or in a new tab won't show them.</p>
        <p style={{ marginTop: 8 }}>Your order still went through if you saw a confirmation number. You can look it up any time on the order tracking page.</p>
        <div style={{ display: 'flex', gap: 14, marginTop: 32, flexWrap: 'wrap' }}>
          <Link to="/track-order" state={lastOrder} className="btn btn-primary">Track My Order</Link>
          <Link to="/shop" className="btn btn-outline">Continue Shopping</Link>
        </div>
      </div>
    )
  }

  const needsPaymentProof = order.paymentMethod && order.paymentMethod !== 'cod'

  return (
    <div className="wrap confirmation-wrap">
      <div className="confirm-check"><CheckIcon /></div>
      <h1>Order Confirmed</h1>
      <p>Thank you — your order is placed. Keep your order number below; with your phone number it's all you need to follow your order.</p>

      <div className="order-box">
        <div className="summary-row">
          <span>Order Number</span>
          <span className="mono">
            {order.orderNumber}{' '}
            <button type="button" className="btn-line" style={{ fontSize: 11, marginLeft: 6 }} onClick={copyOrderNumber}>
              {copied ? 'Copied ✓' : 'Copy'}
            </button>
          </span>
        </div>
        <div className="summary-row"><span>Shipping To</span><span>{order.address}</span></div>
        <div className="summary-row"><span>Payment</span><span>{paymentMethodLabel(order.paymentMethod)}</span></div>

        {order.items?.length > 0 && (
          <div className="order-box-items">
            {order.items.map((item, i) => (
              <div className="summary-row" key={i}>
                <span>{item.name} ({item.color}/{item.size}) — {item.qty}</span>
                <span>{formatPrice(item.price * item.qty)}</span>
              </div>
            ))}
          </div>
        )}

        {order.subtotal != null && <div className="summary-row"><span>Subtotal</span><span>{formatPrice(order.subtotal)}</span></div>}
        {order.shipping != null && <div className="summary-row"><span>Shipping</span><span>{formatPrice(order.shipping)}</span></div>}
        {order.discount > 0 && <div className="summary-row"><span>Discount</span><span>-{formatPrice(order.discount)}</span></div>}
        <div className="summary-row total"><span>Total</span><span>{formatPrice(order.total)}</span></div>
      </div>

      {order.paymentMethod === 'cod' && (
        <p style={{ marginTop: -10, marginBottom: 20 }}>Have the total ready in cash when your order arrives.</p>
      )}

      {needsPaymentProof && (
        <div className="confirm-whatsapp-nudge">
          <p>One last step — send us a screenshot of your transfer on WhatsApp so we can confirm your payment and start preparing your order.</p>
          <a
            href={`${BRAND_WHATSAPP}?text=${encodeURIComponent(`Hi OATHWEAR, here is my payment screenshot for order ${order.orderNumber}:`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn whatsapp-cta"
          >
            <FaWhatsapp /> Send Screenshot on WhatsApp
          </a>
        </div>
      )}

      <OrderProgress status="confirmed" />

      <p style={{ textAlign: 'center', marginTop: 24, fontSize: 13.5, color: 'var(--muted)' }}>
        Questions about your order?{' '}
        <a
          href={`${BRAND_WHATSAPP}?text=${encodeURIComponent(`Hi OATHWEAR, I have a question about my order ${order.orderNumber}.`)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-line"
        >
          Message us on WhatsApp
        </a>
      </p>

      <div style={{ display: 'flex', gap: 14, marginTop: 40, justifyContent: 'center', flexWrap: 'wrap' }}>
        <Link to="/track-order" state={{ orderNumber: order.orderNumber, phone: order.phone }} className="btn-line" style={{ display: 'inline-flex', alignItems: 'center' }}>Track This Order</Link>
        <Link to="/shop" className="btn btn-outline">Continue Shopping</Link>
        <Link to="/leave-review" className="btn-line" style={{ display: 'inline-flex', alignItems: 'center' }}>Already Own a Set? Leave a Review</Link>
      </div>
    </div>
  )
}

