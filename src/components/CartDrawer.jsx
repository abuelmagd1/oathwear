import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCart } from '../context/CartContext'
import { useUI } from '../context/UIContext'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { useProducts } from '../context/ProductsContext'
import Garment from './Garment'
import { colorHex, productImageMeta } from '../data/products'
import { formatPrice } from '../lib/currency'
import { CloseIcon } from './Icons'
import { useImageOk } from '../hooks/useImageOk'

function CartItemMedia({ photo, type, color }) {
  const [photoOk, , markPhotoFailed] = useImageOk(photo?.url)
  if (photo && photoOk) {
    return <img src={photo.url} alt="" onError={markPhotoFailed} style={{ width: '100%', height: 'auto', display: 'block' }} />
  }
  return <Garment type={type} color={color} />
}

export default function CartDrawer() {
  const { items, updateQty, removeItem, addItem, subtotal, totalQty, getMaxQty, staleNotice, dismissStaleNotice } = useCart()
  const { cartOpen, setCartOpen } = useUI()
  const { products } = useProducts()
  const panelRef = useFocusTrap(cartOpen)
  // Same safety net as the full Cart page (Cart.jsx) — this drawer is if
  // anything the more frequently used of the two (it's what opens right
  // after "Add to Cart"), so an accidental tap on "Remove" here deserves
  // the same few-second undo window, not a weaker version of it.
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

  return (
    <div className={`cart-drawer ${cartOpen ? 'open' : ''}`} role="dialog" aria-modal="true" aria-label="Shopping cart" ref={panelRef} inert={cartOpen ? undefined : ''}>
      <div className="drawer-head">
        <h3>Cart {totalQty > 0 && <span className="mono" style={{ fontSize: 12, color: 'var(--muted)' }}>({totalQty})</span>}</h3>
        <button className="drawer-close" onClick={() => setCartOpen(false)} aria-label="Close cart"><CloseIcon /></button>
      </div>

      {staleNotice && (
        <div className="notice-banner warning" style={{ margin: '16px 20px 0' }}>
          <p>Some saved items were unavailable and were adjusted.</p>
          <button className="notice-close" onClick={dismissStaleNotice} aria-label="Dismiss">✕</button>
        </div>
      )}

      {lastRemoved && (
        <div className="notice-banner" role="status" style={{ margin: '16px 20px 0' }}>
          <p>Removed {lastRemoved.item.name} ({lastRemoved.item.color} / {lastRemoved.item.size}).</p>
          <button type="button" className="btn-line" style={{ padding: '6px 14px', fontSize: 11.5 }} onClick={handleUndo}>Undo</button>
        </div>
      )}

      <div className="cart-items">
        {items.length === 0 ? (
          <div className="cart-empty">
            <p>Your cart is empty.</p>
            <p style={{ marginTop: 8 }}>
              <Link to="/shop" className="btn-line" onClick={() => setCartOpen(false)}>Shop sets →</Link>
            </p>
          </div>
        ) : items.map(item => {
          const maxQty = getMaxQty(item.id, item.color, item.size)
          const atMax = item.qty >= maxQty
          const fullProduct = products.find(p => p.id === item.id)
          const photo = fullProduct ? productImageMeta(fullProduct, item.color) : null
          return (
            <div className="cart-item" key={`${item.id}-${item.color}-${item.size}`}>
              <div className="ci-media">
                <CartItemMedia photo={photo} type={item.type} color={fullProduct ? colorHex(fullProduct, item.color) : '#8B8F94'} />
              </div>
              <div className="ci-info">
                <h6>{item.name}</h6>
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

      {items.length > 0 && (
        <div className="drawer-foot">
          <div className="drawer-sub"><span>Subtotal</span><span>{formatPrice(subtotal)}</span></div>
          <Link to="/checkout" className="btn btn-primary btn-block" onClick={() => setCartOpen(false)}>Proceed to Checkout</Link>
          <div className="drawer-note">Shipping and taxes calculated at checkout</div>
        </div>
      )}
    </div>
  )
}