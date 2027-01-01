// Thin wrapper around the Meta Pixel (window.fbq, loaded in index.html).
// Every call is guarded so a blocked pixel (ad-blocker, offline, CSP) can
// never throw and break the storefront. The same calls also feed our own
// funnel log (funnel.js) that powers the admin Marketing page.
import { isInternalTraffic, setInternalTraffic } from './internalTraffic'
import { logFunnelEvent } from './funnel'

const CURRENCY = 'EGP'

// usePixelPageView flags an admin's device through this.
export { setInternalTraffic }

// Marketing settings come from the admin Marketing page (site_settings row
// "marketing"), so tracking can be paused or the Purchase timing changed
// without redeploying the site:
//   enabled              - false pauses everything sent to Meta
//   purchaseAfterPayment - true: e-wallet / InstaPay orders are NOT reported as a
//     Purchase when placed (the money hasn't arrived yet); the browser sends a
//     custom OrderAwaitingPayment event instead and the real Purchase comes from
//     the Supabase Edge Function meta-capi-purchase once you confirm payment.
//     Only turn it on after that function is deployed (supabase/NOTES-AR.md).
//     Cash-on-delivery orders are always a Purchase at placement.
const DEFAULT_CONFIG = { enabled: true, purchaseAfterPayment: false }
let config = { ...DEFAULT_CONFIG }
let configured = false
const pending = []

export function parseMarketingSettings(raw) {
  try {
    const o = JSON.parse(raw)
    return { enabled: o.pixelEnabled !== false, purchaseAfterPayment: o.purchaseAfterPayment === true }
  } catch {
    return { ...DEFAULT_CONFIG }
  }
}

function send(args) {
  try {
    if (!config.enabled) return
    if (typeof window !== 'undefined' && typeof window.fbq === 'function') window.fbq(...args)
  } catch { /* tracking must never break the app */ }
}

// Events that happen before the settings have loaded are held briefly, then
// sent (or dropped, if tracking is paused) once configurePixel runs.
export function configurePixel(next) {
  config = { ...DEFAULT_CONFIG, ...next }
  configured = true
  pending.splice(0).forEach(send)
}

function fbq(...args) {
  try {
    if (isInternalTraffic()) return
    if (!configured) {
      if (pending.length < 50) pending.push(args)
      return
    }
    send(args)
  } catch { /* tracking must never break the app */ }
}

// If the settings never arrive (slow or unreachable backend), carry on with the
// defaults after a few seconds so events aren't lost.
if (typeof window !== 'undefined') {
  setTimeout(() => { if (!configured) configurePixel({}) }, 3000)
}

export const trackPageView = () => fbq('track', 'PageView')

export const trackViewContent = (product) => {
  if (!product) return
  logFunnelEvent('view_content', { productId: String(product.id) })
  fbq('track', 'ViewContent', {
    content_ids: [String(product.id)],
    content_name: product.name,
    content_type: 'product',
    value: Number(product.price) || 0,
    currency: CURRENCY
  })
}

export const trackAddToCart = (product, qty = 1) => {
  if (!product) return
  const value = (Number(product.price) || 0) * qty
  logFunnelEvent('add_to_cart', { productId: String(product.id), value })
  fbq('track', 'AddToCart', {
    content_ids: [String(product.id)],
    content_name: product.name,
    content_type: 'product',
    value,
    currency: CURRENCY
  })
}

export const trackInitiateCheckout = (items, value) => {
  if (!items?.length) return
  logFunnelEvent('initiate_checkout', { value: Number(value) || 0 })
  fbq('track', 'InitiateCheckout', {
    content_ids: items.map(i => String(i.id)),
    content_type: 'product',
    num_items: items.reduce((s, i) => s + (i.qty || 1), 0),
    value: Number(value) || 0,
    currency: CURRENCY
  })
}

function orderParams(order) {
  return {
    content_ids: (order.items || []).map(i => String(i.id ?? i.product_id ?? '')).filter(Boolean),
    content_type: 'product',
    num_items: (order.items || []).reduce((s, i) => s + (i.qty || 1), 0),
    value: Number(order.total) || 0,
    currency: CURRENCY
  }
}

// eventID = order number, so Meta de-duplicates if this ever fires twice.
export const trackPurchase = (order) => {
  if (!order) return
  fbq('track', 'Purchase', orderParams(order), { eventID: order.orderNumber })
}

// Called once when an order is placed. Decides whether that moment counts as
// a Purchase (cash on delivery) or just as an order still waiting for its
// payment to be confirmed (e-wallet / InstaPay).
export const trackOrderPlaced = (order) => {
  if (!order) return
  if (order.paymentMethod === 'cod' || !config.purchaseAfterPayment) {
    trackPurchase(order)
    return
  }
  fbq('trackCustom', 'OrderAwaitingPayment', orderParams(order), { eventID: order.orderNumber })
}
