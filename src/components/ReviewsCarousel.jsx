import { useState, useEffect, useRef, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { StarIcon, ArrowIcon } from './Icons'
import { useProducts } from '../context/ProductsContext'
import { findProductById, productImages } from '../data/products'
import PhotoLightbox from './PhotoLightbox'
import '../styles/review-photos.css'

function timeAgo(dateStr) {
  const diffMs = Date.now() - new Date(dateStr).getTime()
  const days = Math.max(0, Math.floor(diffMs / 86400000))
  if (days < 1) return 'Today'
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`
  const months = Math.floor(days / 30)
  if (months < 12) return `${months} month${months === 1 ? '' : 's'} ago`
  const years = Math.floor(months / 12)
  return `${years} year${years === 1 ? '' : 's'} ago`
}

// Deterministic so the same reviewer always gets the same avatar color,
// instead of it changing every time the list re-renders.
const AVATAR_COLORS = ['#3F7A70', '#B5564A', '#8A6D3B', '#5A6B8C', '#7A5A8C']
function avatarColor(name) {
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0
  return AVATAR_COLORS[hash % AVATAR_COLORS.length]
}

// Up to four photos laid out as one tidy tile (1 wide, 2 side by side, 3 as one
// tall + two small, 4 as a grid). A fifth or later photo shows as "+N" on the
// last tile. Every tile opens the full-screen viewer.
function ReviewPhotos({ images, onOpen }) {
  const shown = images.slice(0, 4)
  const extra = images.length - shown.length
  return (
    <div className={`rc-gallery rc-gallery-${shown.length}`}>
      {shown.map((src, i) => (
        <button
          key={`${src}-${i}`}
          type="button"
          className="rc-gallery-item"
          onClick={e => onOpen(i, e.currentTarget.getBoundingClientRect())}
          aria-label={`View photo ${i + 1} of ${images.length}`}
        >
          <img src={src} alt="" loading="lazy" />
          {i === shown.length - 1 && extra > 0 && <span className="rc-gallery-more">+{extra}</span>}
        </button>
      ))}
    </div>
  )
}

function ReviewCard({ review, index, cardRef, hideProduct }) {
  const [viewer, setViewer] = useState(null) // { index, rect }
  const { products } = useProducts()
  const product = review.product_id ? findProductById(products, review.product_id) : null
  const productPhoto = product ? productImages(product, product.colors[0])[0] : null
  const name = review.customer_name?.trim() || 'Anonymous'
  const hasPhotos = Array.isArray(review.images) && review.images.length > 0

  return (
    <div className={`rc-card ${hasPhotos ? 'rc-card--photos' : 'rc-card--text'}`} ref={cardRef} data-index={index}>
      <svg className="rc-quote-mark" viewBox="0 0 48 36" aria-hidden="true">
        <path d="M0 36V21.6C0 9.6 6.9 2.1 18.6 0l2.7 6C13.8 8.1 10.5 12.3 10.2 18.6H19.2V36H0ZM27.9 36V21.6C27.9 9.6 34.8 2.1 46.5 0L49.2 6C41.7 8.1 38.4 12.3 38.1 18.6H47.1V36H27.9Z" />
      </svg>

      <div className="rc-top">
        <div className="rc-stars">
          {Array(5).fill(0).map((_, i) => <StarIcon key={i} style={{ opacity: i < review.rating ? 1 : .2 }} />)}
        </div>
        {hasPhotos && <span className="rc-photo-tag">With Photos</span>}
      </div>

      {/* Photos lead the card: they are the first thing the eye lands on, and the
          comment (which stretches to fill the card) sits under them. */}
      {hasPhotos && <ReviewPhotos images={review.images} onOpen={(index, rect) => setViewer({ index, rect })} />}

      {review.comment && <p className="rc-comment">{review.comment}</p>}

      <div className="rc-attrib">
        <div className="rc-avatar" style={{ background: avatarColor(name) }}>{name[0].toUpperCase()}</div>
        <div className="rc-who">
          <b>{name}</b>
          <span className="rc-time">{timeAgo(review.created_at)}</span>
        </div>
      </div>

      {product && !hideProduct && (
        <Link to={`/product/${product.slug}`} className="rc-product">
          <span className="rc-product-thumb">
            {productPhoto ? <img src={productPhoto.url} alt="" /> : null}
          </span>
          <span className="rc-product-name">{product.name}</span>
          <ArrowIcon className="rc-product-arrow" />
        </Link>
      )}

      {viewer && (
        <PhotoLightbox
          items={review.images.map(src => ({
            src,
            name,
            rating: review.rating,
            comment: review.comment,
            // On a product's own page the product link would just point back here.
            product: product && !hideProduct ? { name: product.name, slug: product.slug } : null
          }))}
          startIndex={viewer.index}
          originRect={viewer.rect}
          onClose={() => setViewer(null)}
        />
      )}
    </div>
  )
}

// Shared carousel used on both the general /reviews page and a single
// product's review section. Native horizontal scroll-snap is the base
// (.rc-viewport), so a phone swipe or trackpad gesture is the browser's
// own smooth, momentum-scrolled behavior — nothing reimplemented there.
// On top of that we make every other common input method work too,
// since a plain overflow-x:auto strip is only actually usable with a
// trackpad or a touchscreen out of the box:
//   - mouse click-and-drag (a normal external mouse has no swipe)
//   - a plain vertical mouse wheel (most mice have no horizontal wheel)
//   - left/right arrow keys once the strip has focus
//   - the dots, for jumping straight to a specific review
// A slight "peek" of the next card at the edge (see .rc-card in CSS)
// signals there's more to scroll before the user even touches anything,
// and the left/right edge fades reinforce that while scrolling.
// hideProduct: on a product's own page every review is already about that
// product, so the product link under each card would just point back here.
export default function ReviewsCarousel({ reviews, hideProduct = false }) {
  const viewportRef = useRef(null)
  const cardRefs = useRef([])
  const [activeIndex, setActiveIndex] = useState(0)
  const [atStart, setAtStart] = useState(true)
  const [atEnd, setAtEnd] = useState(true)
  const drag = useRef({ active: false, moved: false, startX: 0, startScroll: 0 })

  cardRefs.current = []

  const updateEdges = useCallback(() => {
    const el = viewportRef.current
    if (!el) return
    const maxScroll = el.scrollWidth - el.clientWidth
    setAtStart(el.scrollLeft <= 4)
    setAtEnd(maxScroll <= 4 || el.scrollLeft >= maxScroll - 4)
  }, [])

  useEffect(() => {
    const el = viewportRef.current
    if (!el) return
    updateEdges()
    el.addEventListener('scroll', updateEdges, { passive: true })
    const ro = new ResizeObserver(updateEdges)
    ro.observe(el)
    return () => { el.removeEventListener('scroll', updateEdges); ro.disconnect() }
  }, [updateEdges, reviews.length])

  // Highlights whichever card is actually centered in view right now —
  // covers dot clicks, drag, wheel and keyboard nav, and a raw
  // swipe/trackpad scroll with the same logic, since they all just move
  // the same scroll container.
  useEffect(() => {
    const el = viewportRef.current
    if (!el || reviews.length === 0) return
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
          setActiveIndex(Number(entry.target.dataset.index))
        }
      })
    }, { root: el, threshold: [0.6] })
    cardRefs.current.forEach(node => node && observer.observe(node))
    return () => observer.disconnect()
  }, [reviews])

  // A plain vertical mouse wheel over the strip scrolls it sideways —
  // otherwise anyone without a trackpad has no way to move the strip at
  // all besides dragging or the dots. Once the strip is fully scrolled
  // in the wheel's direction, the event is let through so the page
  // keeps scrolling normally instead of feeling stuck under the mouse.
  function onWheel(e) {
    const el = viewportRef.current
    if (!el || e.deltaY === 0) return
    const maxScroll = el.scrollWidth - el.clientWidth
    if (e.deltaY > 0 && el.scrollLeft >= maxScroll - 1) return
    if (e.deltaY < 0 && el.scrollLeft <= 1) return
    el.scrollLeft += e.deltaY
    e.preventDefault()
  }

  // Click-and-drag with a normal mouse. `moved` past a small threshold
  // suppresses the click that would otherwise fire on mouseup — without
  // that guard, dragging across a card would also follow its product
  // link, which is a common and annoying bug in hand-rolled drag lists.
  function onPointerDown(e) {
    const el = viewportRef.current
    if (!el || e.pointerType === 'touch') return // touch already has native scrolling
    drag.current = { active: true, moved: false, startX: e.clientX, startScroll: el.scrollLeft, pointerId: e.pointerId, captured: false }
  }
  function onPointerMove(e) {
    const el = viewportRef.current
    if (!el || !drag.current.active) return
    const dx = e.clientX - drag.current.startX
    if (Math.abs(dx) > 4) {
      drag.current.moved = true
      // Capture the pointer only once it is really a drag. Capturing on
      // pointerdown would redirect the click of a plain tap on a photo or the
      // product link to the strip itself.
      if (!drag.current.captured) {
        drag.current.captured = true
        try { el.setPointerCapture(drag.current.pointerId) } catch { /* pointer already gone */ }
      }
    }
    el.scrollLeft = drag.current.startScroll - dx
  }
  function endDrag() { drag.current.active = false }
  function onCardClickCapture(e) {
    if (drag.current.moved) { e.preventDefault(); e.stopPropagation() }
    drag.current.moved = false
  }

  function goTo(i) {
    cardRefs.current[i]?.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' })
  }

  function onKeyDown(e) {
    // Keys pressed inside the photo viewer (rendered in <body> but part of this
    // card's React tree) are not for the strip.
    if (!e.currentTarget.contains(e.target)) return
    if (e.key === 'ArrowRight') { e.preventDefault(); goTo(Math.min(activeIndex + 1, reviews.length - 1)) }
    if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(Math.max(activeIndex - 1, 0)) }
  }

  if (reviews.length === 0) return null

  return (
    <div className={`rc-carousel ${atStart ? 'at-start' : ''} ${atEnd ? 'at-end' : ''}`}>
      <div
        className="rc-viewport"
        ref={viewportRef}
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerLeave={endDrag}
        onClickCapture={onCardClickCapture}
        tabIndex={0}
        role="region"
        aria-label="Customer reviews, scrollable"
        onKeyDown={onKeyDown}
      >
        {reviews.map((r, i) => (
          <ReviewCard key={r.id} review={r} index={i} hideProduct={hideProduct} cardRef={el => { cardRefs.current[i] = el }} />
        ))}
      </div>

      {reviews.length > 1 && (
        <div className="rc-dots">
          {reviews.map((_, i) => (
            <button
              key={i}
              type="button"
              className={`rc-dot ${i === activeIndex ? 'active' : ''}`}
              onClick={() => goTo(i)}
              aria-label={`Go to review ${i + 1}`}
            />
          ))}
        </div>
      )}
    </div>
  )
}

// All reviews at once, in rows of three (two on tablets, one on phones) —
// no sideways scrolling, so nothing is hidden behind a swipe. Uses the
// exact same card as the carousel, so the look is identical.
export function ReviewsGrid({ reviews, hideProduct = false }) {
  if (reviews.length === 0) return null
  return (
    <div className="rc-grid">
      {reviews.map((r, i) => (
        <ReviewCard key={r.id} review={r} index={i} hideProduct={hideProduct} />
      ))}
    </div>
  )
}
