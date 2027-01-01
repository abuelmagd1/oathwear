import { useState } from 'react'
import { Link } from 'react-router-dom'
import Garment from './Garment'
import RotatingImage from './RotatingImage'
import { SIZES, stockFor, colorHex, allProductImages, discountPercent } from '../data/products'
import { formatPrice } from '../lib/currency'
import { useWishlist } from '../context/WishlistContext'
import { useCart } from '../context/CartContext'
import { useUI } from '../context/UIContext'
import { HeartIcon } from './Icons'
import { trackAddToCart } from '../lib/pixel'

// Finds the first color/size combination that's actually in stock, so
// "Quick Add" can genuinely add an item instead of just being a second
// link to the same page the card already opens.
function firstAvailableVariant(product) {
  for (const color of product.colors) {
    for (const size of SIZES) {
      if (stockFor(product, color, size) > 0) return { color, size }
    }
  }
  return null
}

// Rotates through every real photo attached to this product (every
// color's photos, deduped) rather than locking the card to whichever
// color is currently being hovered. That's deliberate: RotatingImage
// preloads its whole photo list up front, so if we only ever handed it
// the currently-previewed color's photo, hovering a different swatch
// would swap to a URL that hasn't been preloaded yet — and the split
// second before it loads is exactly the "empty box / illustration
// flash" this site refuses to show anywhere. Feeding it the full,
// already-known photo set instead means every photo is preloaded the
// moment the card mounts, so both the automatic 5s rotation and any
// later interaction are always swapping between already-loaded photos.
// Falls back to the vector illustration (in the swatch's own color)
// only when the product has no real photos at all.
function ProductCardMedia({ product, previewColor, priority }) {
  const photos = allProductImages(product)
  return (
    <RotatingImage
      photos={photos}
      alt={product.name}
      priority={priority}
      fallback={<div className="garment-wrap main"><Garment type={product.type} color={colorHex(product, previewColor)} /></div>}
    />
  )
}

export default function ProductCard({ product, priority = false }) {
  const [previewColor, setPreviewColor] = useState(product.colors[0])
  const [justAdded, setJustAdded] = useState(false)
  const { has, toggle } = useWishlist()
  const { addItem } = useCart()
  const { showToast } = useUI()
  const wished = has(product.id)

  function handleWishlist(e) {
    e.preventDefault()
    e.stopPropagation()
    toggle(product.id)
    showToast(wished ? 'Removed from wishlist' : 'Saved to wishlist')
  }

  function handleQuickAdd(e) {
    e.preventDefault()
    e.stopPropagation()
    if (justAdded) return
    const variant = firstAvailableVariant(product)
    if (!variant) {
      showToast(`${product.name} is currently out of stock`)
      return
    }
    const { added, cappedAt } = addItem(product, variant.color, variant.size, 1)
    if (added > 0) {
      trackAddToCart(product, added)
      showToast(`Added ${product.name} (${variant.color} / ${variant.size}) to cart`)
      setJustAdded(true)
      setTimeout(() => setJustAdded(false), 1200)
    } else if (cappedAt != null) {
      showToast(`Only ${cappedAt} left — already in your cart`)
    }
  }

  const discount = discountPercent(product)

  return (
    <div className="p-card">
      <Link to={`/product/${product.slug}`} className="p-card-link" aria-label={`View ${product.name}`} />
        <div className="p-media">
          {(product.badge || discount) && (
          <div className="p-badges">
            {product.badge && (
              <span className={`p-badge ${product.badge === 'SALE' ? 'sale' : product.badge === 'NEW' ? 'new' : ''}`}>
                {product.badge}
              </span>
            )}
            {discount && <span className="p-badge discount">{discount}%off</span>}
          </div>
        )}
        <button className={`p-wish ${wished ? 'active' : ''}`} onClick={handleWishlist} aria-label={wished ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`} aria-pressed={wished}>
          <HeartIcon />
        </button>
        <ProductCardMedia product={product} previewColor={previewColor} priority={priority} />
        <button className="p-quickadd" onClick={handleQuickAdd}>{justAdded ? 'Added ✓' : 'Quick Add'}</button>
      </div>
      <div className="p-info">
        <div>
          <div className="p-cat">{product.categoryLabel}</div>
          <h4>{product.name}</h4>
          <div className="p-swatches">
            {product.colors.map(c => (
              <button
                key={c}
                type="button"
                className="p-swatch"
                style={{ background: colorHex(product, c) }}
                aria-label={`Preview ${product.name} in ${c}`}
                aria-pressed={previewColor === c}
                onMouseEnter={() => setPreviewColor(c)}
                onFocus={() => setPreviewColor(c)}
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); setPreviewColor(c) }}
              />
            ))}
          </div>
        </div>
        <div className="p-price">
          {product.compareAt && <span className="was">{formatPrice(product.compareAt)}</span>}
          {formatPrice(product.price)}
        </div>
      </div>
    </div>
  )
}
