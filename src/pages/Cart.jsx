import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCart } from '../context/CartContext'
import { useProducts } from '../context/ProductsContext'
import Garment from '../components/Garment'
import { colorHex, productImageMeta } from '../data/products'
import { formatPrice } from '../lib/currency'
import BackButton from '../components/BackButton'
import { useImageOk } from '../hooks/useImageOk'
import EditableText from '../components/EditableText'

function CartItemMedia({ photo, type, color }) {
  const [photoOk, , markPhotoFailed] = useImageOk(photo?.url)
  if (photo && photoOk) {
    return <img src={photo.url} alt="" onError={markPhotoFailed} style={{ width: '100%', height: 'auto', display: 'block' }} />
  }
  return <Garment type={type} color={color} />
}

export default function Cart() {
  const { items, updateQty, removeItem, addItem, subtotal, getMaxQty, staleNotice, dismissStaleNotice } = useCart()
  const { products } = useProducts()
  // A single accidental tap on "Remove" (very easy to do on a phone) used
  // to delete the line with no way back short of re-adding it from the
  // product page. This keeps just enough to restore it — the same
  // product/color/size/qty — for a few seconds after removal.
  const [lastRemoved, setLastRemoved] = useState(null)
  const undoTimer = useRef(null)

  useEffect(() => () => clearTimeout(undoTimer.current), [])

  function handleRemove(item, fullProduct) {
    removeItem(item.id, item.color, item.size)
    clearTimeout(undoTimer.current)
    setLastRemoved({ item, fullProduct })
    undoTimer.current = setTimeout(() => setLastRemoved(null), 6000)
  }

  function handleUndo() {
    if (!lastRemoved) return
    clearTimeout(undoTimer.current)
    const { item, fullProduct } = lastRemoved
    if (fullProduct) addItem(fullProduct, item.color, item.size, item.qty)
    setLastRemoved(null)
  }

  if (items.length === 0) {
    return (
      <div className="wrap cart-page-empty" style={{ paddingTop: 'calc(var(--header-h) + 90px)' }}>
        <BackButton fallback="/shop" />
        {staleNotice && (
          <div className="notice-banner warning" style={{ textAlign: 'left', maxWidth: 560, margin: '0 auto 40px' }}>
            <p>Some items in your saved cart are no longer available and were removed automatically.</p>
            <button className="notice-close" onClick={dismissStaleNotice} aria-label="Dismiss">✕</button>
          </div>
        )}
        <h2><EditableText id="cart_empty_title" fallback="Your cart is empty" /></h2>
        <p style={{ color: 'var(--muted)', marginBottom: 30 }}><EditableText id="cart_empty_sub" fallback="Find something built for the shift." /></p>
        <Link to="/shop" className="btn btn-primary">Shop Sets</Link>
      </div>
    )
  }

  return (
    <div className="wrap cart-page">
      <div>
        <BackButton fallback="/shop" />
        <div className="breadcrumb"><Link to="/">Home</Link> / <span>Cart</span></div>
        <h1 style={{ fontFamily: 'var(--display)', fontSize: 34, fontWeight: 500, margin: '14px 0 30px' }}>Your Cart</h1>
        {staleNotice && (
          <div className="notice-banner warning">
            <p>Some items in your cart were unavailable and have been removed or adjusted to match current stock.</p>
            <button className="notice-close" onClick={dismissStaleNotice} aria-label="Dismiss">✕</button>
          </div>
        )}
        {lastRemoved && (
          <div className="notice-banner" role="status">
            <p>Removed {lastRemoved.item.name} ({lastRemoved.item.color} / {lastRemoved.item.size}).</p>
            <button type="button" className="btn-line" style={{ padding: '6px 14px', fontSize: 11.5 }} onClick={handleUndo}>Undo</button>
          </div>
        )}
        <div className="cart-items" style={{ padding: 0, overflow: 'visible' }}>
          {items.map(item => {
            const maxQty = getMaxQty(item.id, item.color, item.size)
            const atMax = item.qty >= maxQty
            const fullProduct = products.find(p => p.id === item.id)
            const photo = fullProduct ? productImageMeta(fullProduct, item.color) : null
            return (
              <div className="cart-item" key={`${item.id}-${item.color}-${item.size}`}>
                <div className="ci-media" style={{ width: 92 }}>
                  <CartItemMedia photo={photo} type={item.type} color={fullProduct ? colorHex(fullProduct, item.color) : '#8B8F94'} />
                </div>
                <div className="ci-info">
                  <h6 style={{ fontSize: 17 }}>{item.name}</h6>
                  <div className="ci-meta">{item.color} / {item.size}</div>
                  <div className="ci-row">
                    <div className="qty-ctrl">
                      <button onClick={() => updateQty(item.id, item.color, item.size, item.qty - 1)} disabled={item.qty <= 1} aria-label={`Decrease quantity of ${item.name}`}>–</button>
                      <span aria-live="polite">{item.qty}</span>
                      <button onClick={() => updateQty(item.id, item.color, item.size, item.qty + 1)} disabled={atMax} aria-label={`Increase quantity of ${item.name}`}>+</button>
                    </div>
                    <span className="ci-price">{formatPrice(item.price * item.qty)}</span>
                  </div>
                  {atMax && <div className="ci-max-note">Max available in stock</div>}
                  <button className="ci-remove" onClick={() => handleRemove(item, fullProduct)}>Remove</button>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div className="summary-card">
        <h3>Order Summary</h3>
        <div className="summary-row"><span>Subtotal</span><span>{formatPrice(subtotal)}</span></div>
        <div className="summary-row"><span>Shipping</span><span style={{ color: 'var(--muted)' }}>Calculated at checkout</span></div>
        <p style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--muted)', margin: '4px 0 16px' }}>
          Delivery price depends on your governorate — pick it at checkout to see the exact amount
          and your final total. You can also apply a coupon code there.
        </p>
        <Link to="/checkout" className="btn btn-primary btn-block" style={{ marginTop: 4 }}>Proceed to Checkout</Link>
      </div>
    </div>
  )
}
