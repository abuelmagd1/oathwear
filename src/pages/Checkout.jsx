import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useCart } from '../context/CartContext'
import { useAuth } from '../context/AuthContext'
import { useProducts } from '../context/ProductsContext'
import { useUI } from '../context/UIContext'
import { useSiteSettings } from '../context/SiteSettingsContext'
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient'
import { PAYMENT_METHODS, PAYMENT_CONFIG } from '../data/payment'
import { BRAND_WHATSAPP } from '../data/brandLinks'
import { GOVERNORATES } from '../data/governorates'
import { activeFreeShippingOffer } from '../lib/offers'
import { formatPrice } from '../lib/currency'
import BackButton from '../components/BackButton'
import EditableText from '../components/EditableText'
import { CopyIcon } from '../components/Icons'
import { FaWhatsapp } from 'react-icons/fa'
import { trackInitiateCheckout } from '../lib/pixel'
import { cleanPhone, phoneProblem } from '../lib/phone'

const emptyForm = {
  phone: '', firstName: '', lastName: '', address: '', city: '', state: '',
  paymentMethod: '', paymentReference: ''
}

// No governorate picked yet -> nothing to charge, since it isn't known
// where the order is going; show the customer their real rate the
// moment they choose one instead of a placeholder that might not match.
// If the admin hasn't set up rates on /admin/shipping at all yet
// (settings row doesn't exist), 60 EGP is a reasonable stand-in rather
// than silently charging nothing.
const FALLBACK_SHIPPING_RATE = 60

function shippingFor(governorate, shippingRates) {
  if (!governorate) return 0
  if (!shippingRates) return FALLBACK_SHIPPING_RATE
  const rate = shippingRates.rates?.[governorate]
  if (rate != null) return Number(rate)
  return shippingRates.default != null ? Number(shippingRates.default) : FALLBACK_SHIPPING_RATE
}

export default function Checkout() {
  const { items, subtotal, totalQty, clearCart } = useCart()
  const { user } = useAuth()
  const { products } = useProducts()
  const { showToast } = useUI()
  const { getJSON } = useSiteSettings()
  const navigate = useNavigate()
  const [form, setForm] = useState(emptyForm)
  const [errors, setErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [orderError, setOrderError] = useState(null)
  const [couponInput, setCouponInput] = useState('')
  const [couponChecking, setCouponChecking] = useState(false)
  const [appliedCoupon, setAppliedCoupon] = useState(null) // { code, discount }
  const [couponMessage, setCouponMessage] = useState(null) // { text, ok }
  const fieldRefs = useRef({})
  // A fast double-tap fires both click events before React re-renders the
  // disabled button, so both calls would still read the same stale
  // `submitting=false` from closure — a plain state check can't stop
  // that. This ref is a plain mutable value set synchronously in
  // handleSubmit, so the second call sees the update immediately and
  // bails before ever reaching the place_order RPC.
  const submittingRef = useRef(false)

  // Meta Pixel: one InitiateCheckout per visit to this page, once the cart
  // is known to have items.
  const checkoutTracked = useRef(false)
  useEffect(() => {
    if (checkoutTracked.current || items.length === 0) return
    checkoutTracked.current = true
    trackInitiateCheckout(items, subtotal)
  }, [items, subtotal])

  useEffect(() => {
    if (!user) return
    setForm(f => ({
      ...f,
      phone: f.phone || user.user_metadata?.whatsapp || '',
      address: f.address || user.user_metadata?.address || ''
    }))
  }, [user])

  if (items.length === 0) {
    return (
      <div className="wrap cart-page-empty" style={{ paddingTop: 'calc(var(--header-h) + 90px)' }}>
        <BackButton fallback="/cart" />
        <h2><EditableText id="checkout_empty_title" fallback="Nothing to check out" /></h2>
        <p style={{ color: 'var(--muted)', marginBottom: 30 }}><EditableText id="checkout_empty_sub" fallback="Your cart is empty." /></p>
        <Link to="/shop" className="btn btn-primary">Shop Sets</Link>
      </div>
    )
  }

  const rawShipping = shippingFor(form.state, getJSON('shipping_rates', null))
  const freeShippingOffer = activeFreeShippingOffer(getJSON('offers', []), totalQty)
  const shipping = freeShippingOffer ? 0 : rawShipping
  const discount = appliedCoupon?.discount || 0
  const total = Math.max(0, subtotal + shipping - discount)

  // A coupon is priced against the subtotal at the moment it's applied.
  // If the cart changes afterward (qty edited, item removed) the discount
  // could now be wrong — clearest, safest thing is to drop it and make
  // the customer re-apply, rather than silently keep a stale amount. The
  // real, trusted check happens again server-side in place_order anyway,
  // but the on-screen total should never lie in the meantime.
  useEffect(() => {
    if (appliedCoupon) {
      setAppliedCoupon(null)
      setCouponMessage({ text: 'Your cart changed — please re-apply your coupon.', ok: false })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subtotal])

  async function applyCoupon() {
    const code = couponInput.trim()
    if (!code) return
    setCouponChecking(true)
    setCouponMessage(null)
    const { data, error } = await supabase.rpc('validate_coupon', { p_code: code, p_subtotal: subtotal, p_user_id: user?.id || null })
    setCouponChecking(false)
    const result = Array.isArray(data) ? data[0] : data
    if (error || !result) {
      setCouponMessage({ text: "Couldn't check that code — please try again.", ok: false })
      return
    }
    if (!result.valid) {
      setAppliedCoupon(null)
      setCouponMessage({ text: result.message, ok: false })
      return
    }
    setAppliedCoupon({ code: code.toUpperCase(), discount: Number(result.discount) })
    setCouponMessage({ text: `Coupon applied — ${formatPrice(result.discount)} off`, ok: true })
  }

  function removeCoupon() {
    setAppliedCoupon(null)
    setCouponInput('')
    setCouponMessage(null)
  }

  function update(field, value) {
    setForm(f => ({ ...f, [field]: value }))
    if (errors[field]) setErrors(e => ({ ...e, [field]: null }))
  }

  function selectPayment(id) {
    setForm(f => ({ ...f, paymentMethod: id, paymentReference: '' }))
    if (errors.paymentMethod) setErrors(e => ({ ...e, paymentMethod: null }))
  }

  async function copyPaymentNumber() {
    try {
      await navigator.clipboard.writeText(PAYMENT_CONFIG.paymentNumber)
      showToast('Number copied')
    } catch {
      showToast(`Number: ${PAYMENT_CONFIG.paymentNumber}`)
    }
  }

  function validate() {
    const next = {}
    const req = ['phone', 'firstName', 'lastName', 'address', 'city', 'state']
    req.forEach(f => { if (!form[f].trim()) next[f] = 'Required' })

    if (!next.phone) {
      const problem = phoneProblem(form.phone)
      if (problem) next.phone = problem
    }
    if (!form.paymentMethod) {
      next.paymentMethod = 'Choose a payment method'
    } else if (form.paymentMethod !== 'cod') {
      const amount = parseFloat(form.paymentReference)
      if (!form.paymentReference.trim() || !Number.isFinite(amount) || amount <= 0) {
        next.paymentReference = 'Enter the amount you sent'
      }
    }

    setErrors(next)

    const firstErrorField = req.find(f => next[f]) || (next.paymentMethod || next.paymentReference ? 'paymentMethod' : Object.keys(next)[0])
    if (firstErrorField && fieldRefs.current[firstErrorField]) {
      fieldRefs.current[firstErrorField].focus?.()
      fieldRefs.current[firstErrorField].scrollIntoView({ behavior: 'smooth', block: 'center' })
    }

    return Object.keys(next).length === 0
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (submittingRef.current) return
    if (!validate()) return
    submittingRef.current = true
    setSubmitting(true)
    setOrderError(null)

    // Timestamp + random keeps this readable as a support-facing order
    // number while making a same-number collision with another order
    // astronomically unlikely (a plain 6-digit random has a real chance
    // of repeating once a few thousand orders exist).
    const orderNumber = 'OW-' + Date.now().toString(36).toUpperCase() + '-' + Math.floor(100 + Math.random() * 900)
    const orderRecord = {
      order_number: orderNumber,
      user_id: user?.id ?? null,
      email: '',
      phone: cleanPhone(form.phone),
      shipping_address: `${form.address.trim()}, ${form.city.trim()}, ${form.state.trim()}`,
      items,
      subtotal,
      shipping,
      discount,
      coupon_code: appliedCoupon?.code || null,
      total,
      payment_method: form.paymentMethod,
      payment_reference: form.paymentMethod === 'cod' ? null : form.paymentReference.trim()
    }

    let savedOrder = null

    if (isSupabaseConfigured) {
      // One atomic call: validates stock, decrements it, computes the
      // authoritative price server-side, and inserts the order — all in
      // a single transaction, so a failure partway through leaves no
      // stock decremented without a matching order.
      const { data: placed, error: placeError } = await supabase.rpc('place_order', {
        p_order_number: orderNumber,
        p_user_id: user?.id ?? null,
        // The site no longer collects an email. orders.email is NOT NULL, so an
        // empty string is stored instead (place_order does no validation on it).
        p_email: '',
        p_phone: cleanPhone(form.phone),
        p_shipping_address: orderRecord.shipping_address,
        p_items: items.map(i => ({ id: i.id, color: i.color, size: i.size, qty: i.qty })),
        p_payment_method: form.paymentMethod,
        p_payment_reference: orderRecord.payment_reference,
        p_coupon_code: appliedCoupon?.code || null,
        p_governorate: form.state
      })

      if (placeError) {
        const match = /insufficient_stock:([^:]+):([^:]+):([^:]+)/.exec(placeError.message || '')
        const couponMatch = /invalid_coupon:/.exec(placeError.message || '')
        if (match) {
          const soldOutProduct = products.find(p => p.id === match[1])
          const label = soldOutProduct ? `${soldOutProduct.name} (${match[2]} / ${match[3]})` : `${match[2]} / ${match[3]}`
          setOrderError(`Sorry — ${label} just sold out while you were checking out. Please update the quantity in your cart and try again.`)
        } else if (couponMatch) {
          setAppliedCoupon(null)
          setOrderError('Your coupon is no longer valid — please remove it or try a different code, then place your order again.')
        } else {
          console.error('[OATHWEAR] Failed to place order:', placeError)
          setOrderError("We couldn't save your order — please try again. Your cart hasn't been cleared.")
        }
        setSubmitting(false)
        submittingRef.current = false
        return
      }

      savedOrder = Array.isArray(placed) ? placed[0] : placed
    } else {
      await new Promise(resolve => setTimeout(resolve, 900))
    }

    const order = {
      orderNumber,
      items: savedOrder?.items ?? items,
      subtotal: savedOrder?.subtotal ?? subtotal,
      shipping: savedOrder?.shipping ?? shipping,
      discount: savedOrder?.discount ?? discount,
      total: savedOrder?.total ?? total,
      phone: orderRecord.phone,
      address: orderRecord.shipping_address,
      paymentMethod: form.paymentMethod
    }
    clearCart()
    navigate('/order-confirmation', { state: { order } })
  }

  const fieldProps = (name, extra = {}) => ({
    ref: (el) => { fieldRefs.current[name] = el },
    value: form[name],
    onChange: e => update(name, e.target.value),
    'aria-invalid': errors[name] ? 'true' : 'false',
    'aria-describedby': errors[name] ? `${name}-error` : undefined,
    ...extra
  })

  const selectedMethod = PAYMENT_METHODS.find(m => m.id === form.paymentMethod)

  return (
    <div className="wrap checkout-grid">
      <form onSubmit={handleSubmit} noValidate>
        <BackButton fallback="/cart" />
        <div className="breadcrumb"><Link to="/">Home</Link> / <Link to="/cart">Cart</Link> / <span>Checkout</span></div>
        <h1 style={{ fontFamily: 'var(--display)', fontSize: 32, fontWeight: 500, margin: '14px 0 40px' }}>Checkout</h1>

        <div className="checkout-step">
          <h3><span className="step-num">1</span> Contact</h3>
          <div>
            <div className="field">
              <label htmlFor="ck-phone">Phone / WhatsApp</label>
              <input id="ck-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="01xxxxxxxxx" {...fieldProps('phone')} />
              {errors.phone && <div className="field-error" id="phone-error">{errors.phone}</div>}
            </div>
          </div>
        </div>

        <div className="checkout-step">
          <h3><span className="step-num">2</span> Shipping</h3>
          <div className="field-grid-2">
            <div className="field">
              <label htmlFor="ck-first">First Name</label>
              <input id="ck-first" autoComplete="given-name" {...fieldProps('firstName')} />
              {errors.firstName && <div className="field-error" id="firstName-error">{errors.firstName}</div>}
            </div>
            <div className="field">
              <label htmlFor="ck-last">Last Name</label>
              <input id="ck-last" autoComplete="family-name" {...fieldProps('lastName')} />
              {errors.lastName && <div className="field-error" id="lastName-error">{errors.lastName}</div>}
            </div>
          </div>
          <div className="field">
            <label htmlFor="ck-address">Address (street, building, floor, area)</label>
            <input id="ck-address" autoComplete="address-line1" {...fieldProps('address')} />
            {errors.address && <div className="field-error" id="address-error">{errors.address}</div>}
          </div>
          <div className="field-grid-2">
            <div className="field">
              <label htmlFor="ck-city">City</label>
              <input id="ck-city" autoComplete="address-level2" {...fieldProps('city')} />
              {errors.city && <div className="field-error" id="city-error">{errors.city}</div>}
            </div>
            <div className="field">
              <label htmlFor="ck-state">Governorate</label>
              <select id="ck-state" autoComplete="address-level1" {...fieldProps('state')}>
                <option value="">Select your governorate</option>
                {GOVERNORATES.map(g => <option key={g} value={g}>{g}</option>)}
              </select>
              {errors.state && <div className="field-error" id="state-error">{errors.state}</div>}
            </div>
          </div>
        </div>

        <div className="checkout-step">
          <h3><span className="step-num">3</span> Payment</h3>
          <div className="payment-method-list" ref={el => { fieldRefs.current.paymentMethod = el }}>
            {PAYMENT_METHODS.map(m => (
              <button
                type="button"
                key={m.id}
                className={`payment-method-option ${form.paymentMethod === m.id ? 'active' : ''}`}
                onClick={() => selectPayment(m.id)}
                aria-pressed={form.paymentMethod === m.id}
              >
                <span className="payment-method-radio" />
                <span className="payment-method-label">{m.label}</span>
              </button>
            ))}
          </div>
          {errors.paymentMethod && <div className="field-error" style={{ marginTop: 8 }}>{errors.paymentMethod}</div>}

          {selectedMethod && (
            <div className="payment-method-note">
              {selectedMethod.manualTransfer ? (
                <div className="manual-transfer-steps">
                  <div className="manual-transfer-step">
                    <span className="step-chip">1</span>
                    <p>
                      Send <b>{formatPrice(total)}</b> to
                      <button type="button" className="payment-number-copy" onClick={copyPaymentNumber}>
                        {PAYMENT_CONFIG.paymentNumber}<CopyIcon />
                      </button>
                    </p>
                  </div>
                  <div className="manual-transfer-step">
                    <span className="step-chip">2</span>
                    <div className="field" style={{ margin: 0, flex: 1 }}>
                      <label htmlFor="ck-payref">Amount you sent (EGP)</label>
                      <input id="ck-payref" type="number" min="0" step="0.01" inputMode="decimal" placeholder={String(total)} {...fieldProps('paymentReference')} />
                      {errors.paymentReference && <div className="field-error" id="paymentReference-error">{errors.paymentReference}</div>}
                    </div>
                  </div>
                  <div className="manual-transfer-step">
                    <span className="step-chip">3</span>
                    <div>
                      <p>Send a screenshot of the transfer on WhatsApp so we can confirm it.</p>
                      <a
                        href={`${BRAND_WHATSAPP}?text=${encodeURIComponent('Hi OATHWEAR, here is my payment screenshot:')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn whatsapp-cta"
                      >
                        <FaWhatsapp /> Send Screenshot on WhatsApp
                      </a>
                    </div>
                  </div>
                </div>
              ) : (
                <p>{selectedMethod.note}</p>
              )}
            </div>
          )}
        </div>

        <button className="btn btn-primary btn-block" disabled={submitting} aria-busy={submitting}>
          {submitting ? 'Placing Order…' : `Place Order — ${formatPrice(total)}`}
        </button>
        {orderError && <div className="field-error" role="alert" style={{ textAlign: 'center', marginTop: 12 }}>{orderError}</div>}
        <p style={{ fontFamily: 'var(--mono)', fontSize: 10.5, color: 'var(--muted)', marginTop: 16, textAlign: 'center' }}>
          {isSupabaseConfigured ? "Your order is saved. We'll confirm payment before shipping." : 'Demo checkout — order is not actually saved.'}
        </p>
      </form>

      <div className="summary-card">
        <h3>Order Summary</h3>
        {items.map(item => (
          <div className="summary-row" key={`${item.id}-${item.color}-${item.size}`}>
            <span>{item.name} ({item.color}/{item.size}) — {item.qty}</span>
            <span>{formatPrice(item.price * item.qty)}</span>
          </div>
        ))}
        <div className="summary-row"><span>Subtotal</span><span>{formatPrice(subtotal)}</span></div>
        <div className="summary-row">
          <span>Shipping</span>
          <span>
            {freeShippingOffer ? (
              form.state ? <><s style={{ color: 'var(--muted)', marginRight: 6 }}>{formatPrice(rawShipping)}</s>Free</> : 'Free'
            ) : !form.state ? 'Select governorate' : formatPrice(shipping)}
          </span>
        </div>
        {freeShippingOffer && (
          <p className="coupon-message ok" style={{ marginTop: -6 }}>
            {freeShippingOffer.headline || 'Free shipping'} applied
          </p>
        )}

        <div className="coupon-block">
          {appliedCoupon ? (
            <div className="coupon-applied">
              <span>Code <b className="mono">{appliedCoupon.code}</b> applied</span>
              <button type="button" onClick={removeCoupon}>Remove</button>
            </div>
          ) : (
            <div className="coupon-row">
              <input
                type="text"
                placeholder="Coupon code"
                value={couponInput}
                onChange={e => setCouponInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); applyCoupon() } }}
                disabled={couponChecking}
              />
              <button type="button" className="btn-line" onClick={applyCoupon} disabled={couponChecking || !couponInput.trim()}>
                {couponChecking ? 'Checking…' : 'Apply'}
              </button>
            </div>
          )}
          {couponMessage && (
            <p className={`coupon-message ${couponMessage.ok ? 'ok' : 'error'}`}>{couponMessage.text}</p>
          )}
        </div>

        {discount > 0 && (
          <div className="summary-row"><span>Discount</span><span>-{formatPrice(discount)}</span></div>
        )}
        <div className="summary-row total"><span>Total</span><span>{formatPrice(total)}</span></div>
      </div>
    </div>
  )
}
