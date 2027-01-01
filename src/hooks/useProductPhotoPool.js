import { useMemo } from 'react'
import { useProducts } from '../context/ProductsContext'

// Every real photo currently attached to a product in this category (its
// main photo plus any per-color photos), deduped. Always shown in full
// (object-fit:contain) — there's no per-photo fit/position/zoom setting.
// Since this reads straight from ProductsContext, adding, editing, or
// removing a product updates the pool automatically — nothing here is a
// fixed pick.
//
// Also returns `loading` (straight from ProductsContext) so a caller can
// tell "there are genuinely no photos for this category" apart from
// "products haven't finished loading yet, so this looks empty for now" —
// the two need very different placeholders while empty.
export function useProductPhotoPool(category) {
  const { products, loading } = useProducts()
  const photos = useMemo(() => {
    const pool = category ? products.filter(p => p.category === category) : products
    const seen = new Set()
    const list = []
    pool.forEach(p => {
      if (p.imageUrl && !seen.has(p.imageUrl)) {
        seen.add(p.imageUrl)
        list.push({ url: p.imageUrl })
      }
      ;(p.colorsMeta || []).forEach(c => {
        const urls = Array.isArray(c.images) && c.images.length ? c.images.filter(Boolean) : (c.image ? [c.image] : [])
        urls.forEach(url => {
          if (!seen.has(url)) {
            seen.add(url)
            list.push({ url })
          }
        })
      })
    })
    return list
  }, [products, category])
  return { photos, loading }
}

