import { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react'
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient'
import { FALLBACK_PRODUCTS, mapDbProduct } from '../data/products'

const ProductsContext = createContext(null)

export function ProductsProvider({ children }) {
  const [products, setProducts] = useState(isSupabaseConfigured ? [] : FALLBACK_PRODUCTS)
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [error, setError] = useState(null)
  const [usingFallback, setUsingFallback] = useState(!isSupabaseConfigured)

  const refresh = useCallback(async () => {
    if (!isSupabaseConfigured) return // already seeded with fallback data above

    setLoading(true)
    setError(null)
    // Wrapped in try/catch: if the request itself throws (network down,
    // DNS failure, an unreachable placeholder URL when Supabase isn't
    // configured, etc.) rather than resolving with a Postgrest error
    // object, this used to leave `loading` stuck true forever with no
    // fallback � an unhandled rejection nobody ever saw, and a page
    // section permanently stuck showing its skeleton.
    try {
      const { data, error: fetchError } = await supabase
        .from('products')
        .select('*')
        .order('featured', { ascending: false })

      if (fetchError || !data || data.length === 0) {
        console.error('[OATHWEAR] Failed to load products from Supabase, using fallback catalog:', fetchError)
        setProducts(FALLBACK_PRODUCTS)
        setUsingFallback(true)
        setError(fetchError?.message || 'No products returned')
      } else {
        setProducts(data.map(mapDbProduct))
        setUsingFallback(false)
      }
    } catch (err) {
      console.error('[OATHWEAR] Products request threw, using fallback catalog:', err)
      setProducts(FALLBACK_PRODUCTS)
      setUsingFallback(true)
      setError(err?.message || 'Request failed')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { refresh() }, [refresh])

  const value = useMemo(() => ({
    products, loading, error, usingFallback,
    showBackendNotice: usingFallback && isSupabaseConfigured,
    refresh
  }), [products, loading, error, usingFallback, refresh])

  return (
    <ProductsContext.Provider value={value}>
      {children}
    </ProductsContext.Provider>
  )
}

export function useProducts() {
  const ctx = useContext(ProductsContext)
  if (!ctx) throw new Error('useProducts must be used within ProductsProvider')
  return ctx
}
