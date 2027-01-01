import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { SIZES, findProductBySlug, stockFor, stockLabel, colorHex, productImages, allProductImages, discountPercent } from '../data/products'
import { formatPrice } from '../lib/currency'
import BackButton from '../components/BackButton'
import { useProducts } from '../context/ProductsContext'
import Garment from '../components/Garment'
import ProductGrid from '../components/ProductGrid'
import Reveal from '../components/Reveal'
import SizeGuideModal from '../components/SizeGuideModal'
import { AccordionItem } from '../components/Accordion'
import { useCart } from '../context/CartContext'
import { useWishlist } from '../context/WishlistContext'
import { useUI } from '../context/UIContext'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabaseClient'
import { HeartIcon, CheckIcon, CloseIcon, ArrowIcon } from '../components/Icons'
import { useFocusTrap } from '../hooks/useFocusTrap'
import EditableText from '../components/EditableText'
import { useReviews } from '../context/ReviewsContext'
import ReviewsCarousel from '../components/ReviewsCarousel'
import ReviewsSummary from '../components/ReviewsSummary'
import ReviewModal from '../components/ReviewModal'
import { trackViewContent, trackAddToCart } from '../lib/pixel'

// Structured version of "ask about restock on WhatsApp" — the customer's
// number is saved (one row per product/color/size they're waiting on),
// so the admin has an actual list of who to message once that size is
// back, instead of relying on a WhatsApp thread nobody's tracking.
function NotifyMeForm({ product, color, size }) {
  const { user } = useAuth()
  const [phone, setPhone] = useState(user?.user_metadata?.whatsapp || '')
  const [status, setStatus] = useState('idle') // idle | submitting | done | error

  async function handleSubmit(e) {
    e.preventDefault()
    if (!phone.trim() || status === 'submitting') return
    setStatus('submitting')
    const { error } = await supabase.from('stock_notifications').insert({
      product_id: product.id,
      product_name: product.name,
      color,
      size,
      phone: phone.trim()
    })
    setStatus(error ? 'error' : 'done')
  }

  if (status === 'done') {
    return (
      <div className="pd-notify-done" style={{ marginTop: 10, fontSize: 12.5, color: 'var(--accent-strong)' }}>
        Got it — we'll message you on WhatsApp as soon as {color} / {size} is back.
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="pd-notify-form" style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <input
        type="tel"
        inputMode="tel"
        placeholder="Your WhatsApp number"
        value={phone}
        onChange={e => setPhone(e.target.value)}
        required
        aria-label="Your WhatsApp number"
        style={{ flex: '1 1 180px', background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--foreground)', padding: '10px 12px', fontSize: 13, fontFamily: 'inherit' }}
      />
      <button className="btn-line" style={{ fontSize: 12 }} disabled={status === 'submitting'}>
        {status === 'submitting' ? 'Saving…' : 'Notify Me'}
      </button>
      {status === 'error' && <div className="field-error" style={{ width: '100%' }}>Couldn't save that — try again.</div>}
    </form>
  )
}

export default function Product() {
  const { slug } = useParams()
  const navigate = useNavigate()
  const { products, loading } = useProducts()
  const product = findProductBySlug(products, slug)

  const { addItem } = useCart()
  const { has, toggle } = useWishlist()
  const { showToast, setCartOpen } = useUI()
  const { forProduct: reviewsForProduct } = useReviews()

  const [color, setColor] = useState(product?.colors[0])
  const [size, setSize] = useState(null)
  const [qty, setQty] = useState(1)
  const [view, setView] = useState('front')
  const [photoIndex, setPhotoIndex] = useState(0)
  const [zoomOpen, setZoomOpen] = useState(false)
  const zoomPanelRef = useFocusTrap(zoomOpen)
  const [added, setAdded] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false)
  const [reviewOpen, setReviewOpen] = useState(false)

  // Re-initializes selection state both on a genuine navigation to a new
  // slug AND the moment the async product fetch resolves — without the
  // product?.id dependency, arriving on this page before the catalog has
  // loaded would leave color/size stuck on their initial (empty) values
  // forever, since this effect would have already run once with nothing
  // to select from.
  useEffect(() => {
    setColor(product?.colors[0])
    setSize(null)
    setQty(1)
    setView('front')
    setPhotoIndex(0)
    window.scrollTo(0, 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, product?.id])

  // Every hook in this component must run on EVERY render, in the same
  // order — so the loading / not-found early returns live just above the
  // final `return (` below, after the last hook. They used to sit up here,
  // which made React throw "Rendered more hooks than during the previous
  // render" whenever a product URL was opened directly (fresh visit,
  // refresh, shared link) while the catalog was still loading. Everything
  // derived from `product` below is therefore null-safe.
  // Meta Pixel: one ViewContent per product page view (fires again only
  // when the visitor lands on a different product).
  useEffect(() => {
    if (product) trackViewContent(product)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id])

  const stock = size && product ? stockFor(product, color, size) : null
  const sl = size ? stockLabel(stock) : null
  const canAdd = size && stock > 0
  const qtyAtMax = size && qty >= stock

  // Quantity is only ever meaningful once a size is picked (stock varies
  // by variant), and it must never exceed what's actually available.
  useEffect(() => {
    if (size && stock > 0) setQty(q => Math.min(Math.max(1, q), stock))
    else setQty(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [color, size])

  function handleAdd() {
    if (!canAdd || submitting) return
    setSubmitting(true)
    const { added: addedQty, cappedAt } = addItem(product, color, size, qty)
    if (addedQty > 0) {
      trackAddToCart(product, addedQty)
      setAdded(true)
      showToast(cappedAt != null ? `Added ${addedQty} — that's all we have in stock` : 'Added to cart')
      setTimeout(() => { setAdded(false); setSubmitting(false); setCartOpen(true) }, 650)
    } else {
      showToast('That item is already in your cart at the maximum available quantity')
      setSubmitting(false)
    }
  }

  function handleBuyNow() {
    if (!canAdd || submitting) return
    setSubmitting(true)
    const { added: boughtQty } = addItem(product, color, size, qty)
    if (boughtQty > 0) trackAddToCart(product, boughtQty)
    navigate('/checkout')
  }

  const related = product ? products.filter(p => p.category === product.category && p.id !== product.id).slice(0, 3) : []
  const productReviews = product ? reviewsForProduct(product.id) : []
  const wished = product ? has(product.id) : false
  const discount = product ? discountPercent(product) : null
  const photos = productImages(product, color)
  const activePhoto = photos[Math.min(photoIndex, photos.length - 1)] || null

  // Preloads every photo across every color up front (not just the one
  // currently on screen), and — unlike a plain per-URL "is this one
  // loaded" check — remembers which URLs have already finished across
  // the whole time this product page is open, instead of forgetting
  // that fact and starting over every time the selected photo or color
  // changes. That forgetting is exactly what used to make clicking a
  // thumbnail or a color swatch swap the real photo out for the garment
  // illustration for a beat: the URL was already sitting in the
  // browser's cache, but the old check still waited through another
  // decode() before trusting it. Now that wait only ever happens once,
  // the first time this product's photos load in — after that, every
  // click here is a plain, instant swap between two already-known-good
  // photos, never a flash to a different illustration.
  const [loadedPhotoUrls, setLoadedPhotoUrls] = useState(() => new Set())
  const [failedPhotoUrls, setFailedPhotoUrls] = useState(() => new Set())
  const preloadedPhotoRef = useRef(new Set())
  const allPhotos = product ? allProductImages(product) : []
  const allPhotosKey = allPhotos.map(p => p.url).join('|')

  useEffect(() => {
    allPhotos.forEach(p => {
      if (!p?.url || preloadedPhotoRef.current.has(p.url)) return
      preloadedPhotoRef.current.add(p.url)
      const img = new window.Image()
      const markLoaded = () => setLoadedPhotoUrls(prev => (prev.has(p.url) ? prev : new Set(prev).add(p.url)))
      img.onload = () => {
        // decode() first, not just onload — otherwise the decode cost
        // shows up as a flash right when this photo is swapped in,
        // instead of finishing quietly while it's still preloading.
        if (img.decode) img.decode().then(markLoaded).catch(markLoaded)
        else markLoaded()
      }
      img.onerror = () => setFailedPhotoUrls(prev => (prev.has(p.url) ? prev : new Set(prev).add(p.url)))
      img.src = p.url
      // Belt-and-braces: decode() has had real quirks on some mobile
      // in-app browsers (WhatsApp/Instagram webviews) where its promise
      // can hang indefinitely instead of resolving or rejecting.
      // Without this, that hang would leave a photo stuck behind the
      // illustration forever even though it downloaded fine.
      setTimeout(markLoaded, 3000)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allPhotosKey])

  const hasPhotoAssigned = !!activePhoto && !failedPhotoUrls.has(activePhoto.url) && loadedPhotoUrls.has(activePhoto.url)

  // Escape closes the zoom view; arrow keys move between photos while
  // it's open, same as the thumbnail rail underneath it.
  useEffect(() => {
    if (!zoomOpen) return
    function onKeyDown(e) {
      if (e.key === 'Escape') setZoomOpen(false)
      else if (e.key === 'ArrowRight' && photoIndex < photos.length - 1) setPhotoIndex(i => i + 1)
      else if (e.key === 'ArrowLeft' && photoIndex > 0) setPhotoIndex(i => i - 1)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [zoomOpen, photoIndex, photos.length])

  if (loading) {
    return <div className="page-loading">Loading…</div>
  }

  if (!product) {
    return (
      <div className="not-found">
        <h1>404</h1>
        <p><EditableText id="pd_notfound_sub" fallback="We couldn't find that product. It may have been discontinued or the link may be out of date." /></p>
        <Link to="/shop" className="btn btn-primary">Back to Shop</Link>
      </div>
    )
  }

  return (
    <>
      <div className="wrap">
        <div className="product-detail">
          <div className="pd-gallery">
            {hasPhotoAssigned ? (
              <button type="button" className="natural-photo-frame pd-zoomable" onClick={() => setZoomOpen(true)} aria-label="Zoom in on this photo">
                <img src={activePhoto.url} alt={`${product.name} in ${color}`} onError={() => setFailedPhotoUrls(prev => new Set(prev).add(activePhoto.url))} />
                <span className="pd-zoom-hint">🔍 Zoom</span>
              </button>
            ) : (
              <div className="pd-main">
                <div className="garment-wrap show" role="img" aria-label={`${product.name} in ${color}, ${view} view`}>
                  <Garment type={product.type} color={colorHex(product, color)} view={view} />
                </div>
              </div>
            )}
            {hasPhotoAssigned && photos.length > 1 ? (
              <div className="pd-thumbs">
                {photos.map((p, i) => (
                  <button key={p.url + i} className={`pd-thumb ${i === photoIndex ? 'active' : ''}`} onClick={() => setPhotoIndex(i)} aria-label={`Show photo ${i + 1}`} aria-pressed={i === photoIndex}>
                    <img src={p.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                  </button>
                ))}
              </div>
            ) : !hasPhotoAssigned ? (
              <div className="pd-thumbs">
                {['front', 'back', 'detail'].map(v => (
                  <button key={v} className={`pd-thumb ${view === v ? 'active' : ''}`} onClick={() => setView(v)} aria-label={`Show ${v} view`} aria-pressed={view === v}>
                    <Garment type={product.type} color={colorHex(product, color)} view={v === 'front' ? 'front' : v} />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="pd-info">
            <BackButton fallback="/shop" />
            <div className="breadcrumb">
              <Link to="/">Home</Link> / <Link to={`/shop?category=${product.category}`}>{product.categoryLabel}</Link> / <span>{product.name}</span>
            </div>
            <h1>{product.name}</h1>
            <div className="pd-price">
              {product.compareAt && <span className="was">{formatPrice(product.compareAt)}</span>}
              {formatPrice(product.price)}
              {discount && <span className="pd-discount-badge">{discount}%off</span>}
            </div>
            <p className="pd-desc">{product.desc}</p>

            <div className="pd-block">
              <div className="pd-label"><span>Color — {color}</span></div>
              <div className="pd-colors">
                {product.colors.map(c => (
                  <button key={c} type="button" className={`pd-color ${c === color ? 'active' : ''}`} style={{ background: colorHex(product, c) }}
                    aria-label={`Select color ${c}`} aria-pressed={c === color}
                    onClick={() => { setColor(c); setSize(null); setPhotoIndex(0) }} />
                ))}
              </div>
            </div>

            <div className="pd-block">
              <div className="pd-label"><span>Size {size ? `— ${size}` : ''}</span><button onClick={() => setSizeGuideOpen(true)}>Size Guide</button></div>
              <div className="pd-sizes">
                {SIZES.map(s => {
                  const st = stockFor(product, color, s)
                  const disabled = st <= 0
                  return (
                    <button key={s} className={`pd-size ${size === s ? 'active' : ''} ${disabled ? 'disabled' : ''}`} disabled={disabled} onClick={() => setSize(s)} aria-pressed={size === s} aria-label={disabled ? `${s}, out of stock` : `Select size ${s}`}>
                      {s}
                    </button>
                  )
                })}
              </div>
              {sl && <div className={`pd-stock ${sl.cls}`} aria-live="polite">{sl.text}</div>}
              {sl && sl.cls === 'out' && (
                <NotifyMeForm product={product} color={color} size={size} />
              )}
            </div>

            <div className="pd-qty-row">
              <div className="pd-qty">
                <button onClick={() => setQty(q => Math.max(1, q - 1))} disabled={qty <= 1} aria-label="Decrease quantity">–</button>
                <span aria-live="polite">{qty}</span>
                <button onClick={() => setQty(q => Math.min(stock || 9, q + 1))} disabled={!canAdd || qtyAtMax} aria-label="Increase quantity">+</button>
              </div>
              <button className={`pd-add ${canAdd ? '' : 'disabled'} ${added ? 'added' : ''}`} onClick={handleAdd} disabled={!canAdd || submitting}>
                <span className="lbl lbl-default">{size ? (canAdd ? 'Add to Cart' : 'Out of Stock') : 'Select a Size'}</span>
                <span className="lbl-success"><CheckIcon /> Added</span>
              </button>
            </div>
            {qtyAtMax && <div className="pd-stock low" style={{ marginTop: -10, marginBottom: 16 }}>Max available in stock</div>}

            <div className="pd-secondary-row">
              <button className="btn btn-outline" style={{ flex: 1, justifyContent: 'center' }} disabled={!canAdd || submitting} onClick={handleBuyNow}>Buy Now</button>
              <button className="btn btn-outline icon-btn" style={{ width: 54, justifyContent: 'center' }} onClick={() => { toggle(product.id); showToast(wished ? 'Removed from wishlist' : 'Saved to wishlist') }} aria-label={wished ? 'Remove from wishlist' : 'Add to wishlist'} aria-pressed={wished}>
                <HeartIcon />
              </button>
            </div>

            <div className="pd-accordion">
              <AccordionItem variant="pd" q={<EditableText id="pd_acc_fabric_q" fallback="Fabric & Fit" as="span" />} a={<EditableText id="pd_acc_fabric_a" fallback="Four-way stretch poplin blend. True to size, tapered silhouette. Top and pants sold together as one set." as="span" multiline />} />
              <AccordionItem variant="pd" q={<EditableText id="pd_acc_care_q" fallback="Care" as="span" />} a={<EditableText id="pd_acc_care_a" fallback="Machine wash cold with like colors. Tumble dry low. Avoid bleach and high heat." as="span" multiline />} />
              <AccordionItem variant="pd" q={<EditableText id="pd_acc_shipping_q" fallback="Shipping & Returns" as="span" />} a={<EditableText id="pd_acc_shipping_a" fallback="Delivery price depends on your governorate and is shown at checkout, ships in 1–2 business days. Unworn items returnable within 30 days." as="span" multiline />} />
            </div>
          </div>
        </div>

        <section className="section pd-reviews" id="reviews" style={{ padding: '60px 0 0' }}>
          <h3 className="pd-reviews-title">Customer reviews</h3>
          <ReviewsSummary
            reviews={productReviews}
            action={
              <button type="button" className="btn btn-primary rs-cta" onClick={() => setReviewOpen(true)}>
                {productReviews.length ? 'Write a review' : 'Be the first to review'}
              </button>
            }
          />
          {productReviews.length > 0 && <ReviewsCarousel reviews={productReviews} hideProduct />}
        </section>

        {related.length > 0 && (
          <Reveal className="related-strip">
            <h3><EditableText id="pd_related_title" fallback="You May Also Like" /></h3>
            <ProductGrid products={related} />
          </Reveal>
        )}
      </div>

      <SizeGuideModal open={sizeGuideOpen} onClose={() => setSizeGuideOpen(false)} productName={product?.name} />
      <ReviewModal open={reviewOpen} onClose={() => setReviewOpen(false)} product={product} />

      {zoomOpen && activePhoto && (
        <div className="modal-scrim open pd-zoom-scrim" onClick={() => setZoomOpen(false)}>
          <div
            className="pd-zoom-panel"
            role="dialog"
            aria-modal="true"
            aria-label={`${product.name} in ${color}, zoomed in`}
            ref={zoomPanelRef}
            onClick={e => e.stopPropagation()}
          >
            <button type="button" className="modal-close pd-zoom-close" onClick={() => setZoomOpen(false)} aria-label="Close zoom">
              <CloseIcon />
            </button>
            <img src={activePhoto.url} alt={`${product.name} in ${color}`} />
            {photos.length > 1 && (
              <>
                {photoIndex > 0 && (
                  <button type="button" className="pd-zoom-arrow pd-zoom-arrow-prev" onClick={() => setPhotoIndex(i => i - 1)} aria-label="Previous photo">
                    <ArrowIcon style={{ transform: 'rotate(180deg)' }} />
                  </button>
                )}
                {photoIndex < photos.length - 1 && (
                  <button type="button" className="pd-zoom-arrow pd-zoom-arrow-next" onClick={() => setPhotoIndex(i => i + 1)} aria-label="Next photo">
                    <ArrowIcon />
                  </button>
                )}
                <div className="pd-zoom-counter">{photoIndex + 1} / {photos.length}</div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}
