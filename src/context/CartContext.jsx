import { createContext, useContext, useEffect, useRef, useState, useMemo } from 'react'
import { findProductById, isValidVariant, stockFor } from '../data/products'
import { useProducts } from './ProductsContext'

const CartContext = createContext(null)
const STORAGE_KEY = 'oathwear_cart'

// A cart line is only ever trusted after being checked against the live
// catalog — localStorage can hold data from a previous version of the
// catalog (retired product, removed color, discontinued size), and stock
// numbers can have changed since the line was added.
function sanitize(rawItems, products) {
  if (!Array.isArray(rawItems)) return { items: [], changed: rawItems != null }
  let changed = false
  const items = []
  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') { changed = true; continue }
    const { id, color, size } = raw
    const qty = Number(raw.qty)
    if (!id || !color || !size || !Number.isFinite(qty) || qty < 1) { changed = true; continue }
    if (!isValidVariant(products, id, color, size)) { changed = true; continue }
    const product = findProductById(products, id)
    const maxStock = stockFor(product, color, size)
    if (maxStock <= 0) { changed = true; continue }
    const clampedQty = Math.min(Math.floor(qty), maxStock)
    if (clampedQty !== qty) changed = true
    items.push({
      id: product.id, slug: product.slug, name: product.name, type: product.type,
      price: product.price, color, size, qty: clampedQty
    })
  }
  return { items, changed }
}

export function CartProvider({ children }) {
  const { products, loading: productsLoading } = useProducts()
  const [items, setItems] = useState([])
  const [staleNotice, setStaleNotice] = useState(false)
  const hydrated = useRef(false)

  // Wait for the live product catalog before trusting anything from
  // localStorage — sanitizing against an empty/still-loading product
  // list would otherwise look identical to "everything is invalid" and
  // silently wipe a perfectly good cart on every page load.
  useEffect(() => {
    if (productsLoading || hydrated.current) return
    let raw = null
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      raw = stored ? JSON.parse(stored) : []
    } catch {
      raw = []
    }
    const { items: clean, changed } = sanitize(raw, products)
    setItems(clean)
    if (changed && raw && (Array.isArray(raw) ? raw.length > 0 : true)) setStaleNotice(true)
    hydrated.current = true
  }, [productsLoading, products])

  useEffect(() => {
    if (!hydrated.current) return
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(items)) } catch { /* storage unavailable */ }
  }, [items])

  function getMaxQty(id, color, size) {
    const product = findProductById(products, id)
    if (!product) return 0
    return stockFor(product, color, size)
  }

  // Returns { added, cappedAt } so the UI can tell the user exactly what
  // happened instead of silently under-filling their request.
  function addItem(product, color, size, qty) {
    const requested = Math.max(1, Math.floor(Number(qty) || 1))
    const maxStock = stockFor(product, color, size)
    let result = { added: 0, cappedAt: null }

    setItems(prev => {
      const idx = prev.findIndex(i => i.id === product.id && i.color === color && i.size === size)
      const currentQty = idx > -1 ? prev[idx].qty : 0
      const room = Math.max(0, maxStock - currentQty)
      const toAdd = Math.min(requested, room)
      result = { added: toAdd, cappedAt: toAdd < requested ? maxStock : null }
      if (toAdd <= 0) return prev

      if (idx > -1) {
        const next = [...prev]
        next[idx] = { ...next[idx], qty: currentQty + toAdd }
        return next
      }
      return [...prev, {
        id: product.id, slug: product.slug, name: product.name, type: product.type,
        price: product.price, color, size, qty: toAdd
      }]
    })

    return result
  }

  function updateQty(id, color, size, qty) {
    const maxStock = getMaxQty(id, color, size)
    setItems(prev => prev.map(i => {
      if (i.id !== id || i.color !== color || i.size !== size) return i
      const clamped = Math.max(1, Math.min(Math.floor(qty), maxStock || i.qty))
      return { ...i, qty: clamped }
    }))
  }

  function removeItem(id, color, size) {
    setItems(prev => prev.filter(i => !(i.id === id && i.color === color && i.size === size)))
  }

  function clearCart() { setItems([]) }

  function dismissStaleNotice() { setStaleNotice(false) }

  const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0)
  const totalQty = items.reduce((sum, i) => sum + i.qty, 0)

  const value = useMemo(() => ({
    items, addItem, updateQty, removeItem, clearCart, subtotal, totalQty,
    getMaxQty, staleNotice, dismissStaleNotice
  }), [items, subtotal, totalQty, staleNotice])

  return (
    <CartContext.Provider value={value}>
      {children}
    </CartContext.Provider>
  )
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used within CartProvider')
  return ctx
}
