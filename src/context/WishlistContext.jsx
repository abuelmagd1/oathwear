import { createContext, useContext, useEffect, useRef, useState, useMemo, useCallback } from 'react'
import { useProducts } from './ProductsContext'

const WishlistContext = createContext(null)
const STORAGE_KEY = 'oathwear_wishlist'

export function WishlistProvider({ children }) {
  const { products, loading: productsLoading } = useProducts()
  const [ids, setIds] = useState([])
  const hydrated = useRef(false)

  useEffect(() => {
    if (productsLoading || hydrated.current) return
    let raw = []
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      raw = stored ? JSON.parse(stored) : []
    } catch {
      raw = []
    }
    const validIds = new Set(products.map(p => p.id))
    // Drop any id from a discontinued/renamed product so the wishlist
    // page and the header badge count always agree with each other.
    const clean = Array.isArray(raw) ? raw.filter(id => validIds.has(id)) : []
    setIds(clean)
    hydrated.current = true
  }, [productsLoading, products])

  useEffect(() => {
    if (!hydrated.current) return
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(ids)) } catch { /* storage unavailable */ }
  }, [ids])

  // useCallback (not plain functions) so these keep a stable identity
  // across renders — otherwise they'd be new references every render,
  // which would defeat the useMemo below entirely: it lists them as
  // dependencies, so it would recompute (and hand every consumer a new
  // context value) on every single render of this provider, not just
  // when the wishlist itself actually changes.
  const toggle = useCallback(id => {
    setIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
  }, [])
  const has = useCallback(id => ids.includes(id), [ids])
  const remove = useCallback(id => {
    setIds(prev => prev.filter(x => x !== id))
  }, [])

  return (
    <WishlistContext.Provider value={useMemo(() => ({ ids, toggle, has, remove }), [ids, toggle, has, remove])}>
      {children}
    </WishlistContext.Provider>
  )
}

export function useWishlist() {
  const ctx = useContext(WishlistContext)
  if (!ctx) throw new Error('useWishlist must be used within WishlistProvider')
  return ctx
}