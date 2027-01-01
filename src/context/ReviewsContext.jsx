import { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react'
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient'

const ReviewsContext = createContext(null)

export function ReviewsProvider({ children }) {
  const [reviews, setReviews] = useState([])
  const [loading, setLoading] = useState(isSupabaseConfigured)

  const refresh = useCallback(async () => {
    if (!isSupabaseConfigured) { setLoading(false); return }
    setLoading(true)
    try {
      // RLS only lets this query see status = 'approved' rows for a
      // non-admin caller — the same guarantee holds even if this code
      // changes later.
      const { data, error } = await supabase
        .from('reviews')
        .select('id, rating, comment, customer_name, created_at, product_id, images')
        .eq('status', 'approved')
        .order('created_at', { ascending: false })
      if (!error && data) setReviews(data)
    } catch (err) {
      console.error('[OATHWEAR] Failed to load reviews:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { refresh() }, [refresh])

  const average = reviews.length
    ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
    : null

  // Reviews for one specific product — the same approved list, just
  // filtered, so a product page's reviews are always a subset of what
  // also shows on the general /reviews page rather than a separate pool.
  function forProduct(productId) {
    return reviews.filter(r => r.product_id === productId)
  }

  return (
    <ReviewsContext.Provider value={useMemo(() => ({ reviews, loading, average, refresh, forProduct }), [reviews, loading, average, refresh])}>
      {children}
    </ReviewsContext.Provider>
  )
}

export function useReviews() {
  const ctx = useContext(ReviewsContext)
  if (!ctx) throw new Error('useReviews must be used within ReviewsProvider')
  return ctx
}