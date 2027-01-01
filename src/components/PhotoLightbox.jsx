import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { StarIcon, CloseIcon, ArrowIcon } from './Icons'
import '../styles/review-photos.css'

// Full-screen viewer for customer review photos.
//   items:      [{ src, name, rating, comment, product? }]  (one entry per photo)
//   startIndex: which photo to open on
//   originRect: screen rectangle of the thumbnail that was clicked — the photo
//               grows out of it when the viewer opens
//   onClose:    called once the viewer has finished closing
//
// Input: mouse (arrows, thumbnails, wheel / double-click zoom, drag to pan),
// keyboard (Esc, left/right, + - 0, Tab trapped inside) and touch (swipe to
// browse, swipe up or down to dismiss, pinch and double-tap to zoom).
// It is drawn into <body> through a portal so the review card or carousel it
// was opened from can never clip it.

const MAX_SCALE = 4
const DOUBLE_TAP_SCALE = 2.5
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const reducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// How far a zoomed photo may be dragged away from the centre.
function panLimits(img, scale) {
  if (!img) return { mx: 0, my: 0 }
  return {
    mx: Math.max(0, (img.offsetWidth * scale - img.offsetWidth) / 2),
    my: Math.max(0, (img.offsetHeight * scale - img.offsetHeight) / 2)
  }
}

export default function PhotoLightbox({ items, startIndex = 0, originRect = null, onClose }) {
  const count = items.length
  const [index, setIndex] = useState(clamp(startIndex, 0, Math.max(count - 1, 0)))
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  const [view, setView] = useState({ s: 1, x: 0, y: 0 }) // zoom + pan
  const [drag, setDrag] = useState(null) // live finger offset while swiping at 1x
  const [moving, setMoving] = useState(false) // finger / mouse is down on the stage
  const [closing, setClosing] = useState(false)
  const [hintGone, setHintGone] = useState(false)

  const panelRef = useFocusTrap(true)
  const imgRef = useRef(null)
  const thumbsRef = useRef(null)
  const direction = useRef(0)
  const viewRef = useRef(view)
  const pointers = useRef(new Map())
  const gesture = useRef({ mode: 'none', startX: 0, startY: 0, startView: view, startDist: 1, startScale: 1, moved: false })
  const lastTap = useRef(null)
  const flipped = useRef(false)
  const closeTimer = useRef(null)
  viewRef.current = view

  const go = useCallback(step => {
    direction.current = step
    setIndex(i => (i + step + count) % count)
  }, [count])

  const select = i => {
    direction.current = i > index ? 1 : -1
    setIndex(i)
  }

  const requestClose = useCallback(() => {
    if (closeTimer.current) return
    if (reducedMotion()) { onClose(); return }
    setClosing(true)
    closeTimer.current = setTimeout(onClose, 180)
  }, [onClose])
  useEffect(() => () => clearTimeout(closeTimer.current), [])

  const zoomAt = useCallback((nextScale, focus) => {
    const v = viewRef.current
    const s = clamp(nextScale, 1, MAX_SCALE)
    if (s <= 1.001) { setView({ s: 1, x: 0, y: 0 }); return }
    const img = imgRef.current
    let x = v.x
    let y = v.y
    if (img && focus) {
      // Keep the point under the cursor / finger where it is while scaling.
      const r = img.getBoundingClientRect()
      const px = focus.x - (r.left + r.width / 2 - v.x)
      const py = focus.y - (r.top + r.height / 2 - v.y)
      x = px - (s * (px - v.x)) / v.s
      y = py - (s * (py - v.y)) / v.s
    }
    const { mx, my } = panLimits(img, s)
    setView({ s, x: clamp(x, -mx, mx), y: clamp(y, -my, my) })
  }, [])

  // Page behind the viewer must not scroll.
  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previous }
  }, [])

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') requestClose()
      else if (e.key === 'ArrowRight') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
      else if (e.key === '+' || e.key === '=') zoomAt(viewRef.current.s * 1.4, null)
      else if (e.key === '-') zoomAt(viewRef.current.s / 1.4, null)
      else if (e.key === '0') zoomAt(1, null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, requestClose, zoomAt])

  useEffect(() => {
    const t = setTimeout(() => setHintGone(true), 4200)
    return () => clearTimeout(t)
  }, [])

  // New photo: back to 1x before the browser paints, and check whether the
  // image is already cached (then there is nothing to wait for).
  useLayoutEffect(() => {
    setView({ s: 1, x: 0, y: 0 })
    setDrag(null)
    setFailed(false)
    const el = imgRef.current
    setLoaded(!!(el && el.complete && el.naturalWidth > 0))
  }, [index])

  // Warm up the neighbours so flicking through is instant, and keep the active
  // thumbnail in view.
  useEffect(() => {
    ;[1, -1].forEach(step => {
      const next = items[(index + step + count) % count]
      if (next) { const img = new Image(); img.src = next.src }
    })
    const active = thumbsRef.current?.querySelector('[aria-current="true"]')
    active?.scrollIntoView?.({ block: 'nearest', inline: 'center' })
  }, [index, items, count])

  // Opening animation: the photo grows out of the thumbnail that was clicked.
  useEffect(() => {
    if (!loaded || flipped.current) return
    flipped.current = true
    const el = imgRef.current
    if (!el || !originRect || reducedMotion() || !el.animate) return
    const end = el.getBoundingClientRect()
    if (!end.width || !end.height) return
    const dx = originRect.left + originRect.width / 2 - (end.left + end.width / 2)
    const dy = originRect.top + originRect.height / 2 - (end.top + end.height / 2)
    const s = clamp(Math.min(originRect.width / end.width, originRect.height / end.height), 0.1, 1)
    el.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(${s})`, opacity: 0.6 },
        { transform: 'translate(0, 0) scale(1)', opacity: 1 }
      ],
      { duration: 340, easing: 'cubic-bezier(.2,.8,.2,1)' }
    )
  }, [loaded, originRect])

  // ---- pointer gestures on the stage (swipe / pan / pinch / double-tap) ----
  function onPointerDown(e) {
    if (e.target.closest('button, a')) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    setMoving(true)
    const g = gesture.current
    const v = viewRef.current
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      g.mode = 'pinch'
      g.startDist = Math.hypot(a.x - b.x, a.y - b.y) || 1
      g.startScale = v.s
      g.moved = true
    } else {
      g.mode = v.s > 1 ? 'pan' : 'swipe'
      g.startX = e.clientX
      g.startY = e.clientY
      g.startView = v
      g.moved = false
    }
  }

  function onPointerMove(e) {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const g = gesture.current
    if (g.mode === 'pinch' && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()]
      const s = clamp((g.startScale * Math.hypot(a.x - b.x, a.y - b.y)) / g.startDist, 1, MAX_SCALE)
      const { mx, my } = panLimits(imgRef.current, s)
      setView(v => (s === 1 ? { s: 1, x: 0, y: 0 } : { s, x: clamp(v.x, -mx, mx), y: clamp(v.y, -my, my) }))
      return
    }
    const dx = e.clientX - g.startX
    const dy = e.clientY - g.startY
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) g.moved = true
    if (g.mode === 'pan') {
      const { mx, my } = panLimits(imgRef.current, g.startView.s)
      setView({ s: g.startView.s, x: clamp(g.startView.x + dx, -mx, mx), y: clamp(g.startView.y + dy, -my, my) })
    } else if (g.mode === 'swipe' && g.moved) {
      setDrag({ x: dx, y: dy })
    }
  }

  function onPointerEnd(e) {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.delete(e.pointerId)
    const g = gesture.current

    if (g.mode === 'pinch') {
      if (pointers.current.size < 2) {
        if (viewRef.current.s < 1.05) setView({ s: 1, x: 0, y: 0 })
        const left = [...pointers.current.values()][0]
        g.mode = left && viewRef.current.s > 1.05 ? 'pan' : 'none'
        if (left) { g.startX = left.x; g.startY = left.y; g.startView = viewRef.current }
        if (!left) setMoving(false)
      }
      return
    }
    if (pointers.current.size > 0) return
    setMoving(false)

    if (g.mode === 'swipe') {
      const dx = e.clientX - g.startX
      const dy = e.clientY - g.startY
      setDrag(null)
      if (Math.abs(dy) > 110 && Math.abs(dy) > Math.abs(dx) * 1.2) requestClose()
      else if (count > 1 && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.2) go(dx < 0 ? 1 : -1)
    }

    // Double-tap / double-click toggles zoom at that spot.
    if (!g.moved && e.type === 'pointerup') {
      const now = Date.now()
      const last = lastTap.current
      if (last && now - last.t < 320 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 30) {
        lastTap.current = null
        zoomAt(viewRef.current.s > 1 ? 1 : DOUBLE_TAP_SCALE, { x: e.clientX, y: e.clientY })
      } else {
        lastTap.current = { t: now, x: e.clientX, y: e.clientY }
      }
    }
    g.mode = 'none'
  }

  function onWheel(e) {
    zoomAt(viewRef.current.s * Math.exp(-e.deltaY * 0.0022), { x: e.clientX, y: e.clientY })
  }

  if (count === 0) return null
  const item = items[index]
  const zoomed = view.s > 1.001

  // The viewer sits inside the review card in React's tree (even though it is
  // drawn in <body>), so its pointer events and wheel would also reach the
  // reviews carousel underneath and drag it. (Keyboard events are NOT stopped
  // here: the focus trap and the Esc / arrow handlers listen on the document,
  // and the carousel ignores keys that don't come from inside itself.)
  const isolate = e => e.stopPropagation()

  const imgStyle = {
    transform: drag
      ? `translate3d(${drag.x}px, ${drag.y}px, 0) scale(${1 - Math.min(0.15, Math.abs(drag.y) / 1500)})`
      : `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.s})`
  }
  const backdropOpacity = drag ? 1 - Math.min(0.75, Math.abs(drag.y) / 450) : 1
  const slideClass = direction.current > 0 ? 'from-right' : direction.current < 0 ? 'from-left' : ''

  return createPortal(
    <div
      className={`pl-overlay ${closing ? 'closing' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Customer photos"
      ref={panelRef}
      tabIndex={-1}
      onPointerDown={isolate}
      onPointerMove={isolate}
      onPointerUp={isolate}
      onWheel={isolate}
      onClick={isolate}
    >
      <div className="pl-backdrop" style={{ opacity: backdropOpacity }} />
      <div key={`ambient-${index}`} className="pl-ambient" style={{ backgroundImage: `url(${JSON.stringify(item.src)})` }} aria-hidden="true" />

      <div className="pl-top">
        <button type="button" className="pl-btn pl-close" onClick={requestClose} aria-label="Close photo viewer">
          <CloseIcon />
        </button>
        <span className="pl-count" aria-live="polite">{count > 1 ? `${index + 1} / ${count}` : ''}</span>
        <button
          type="button"
          className="pl-btn"
          onClick={() => zoomAt(zoomed ? 1 : DOUBLE_TAP_SCALE, null)}
          aria-label={zoomed ? 'Zoom out' : 'Zoom in'}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="8.5" cy="8.5" r="5.5" />
            <path d="M12.6 12.6L17 17" />
            <path d={zoomed ? 'M6 8.5h5' : 'M6 8.5h5M8.5 6v5'} />
          </svg>
        </button>
      </div>

      <div
        className={`pl-stage ${zoomed ? 'zoomed' : ''} ${moving ? 'moving' : ''}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onWheel={onWheel}
        onClick={e => {
          // A tap on the dark area around the photo closes the viewer; taps on the
          // photo, the arrows or the hint do not, and neither does the end of a drag.
          if (gesture.current.moved || e.target.closest('.pl-img, button, a')) return
          requestClose()
        }}
      >
        {count > 1 && (
          <button type="button" className="pl-btn pl-nav pl-prev" onClick={() => go(-1)} aria-label="Previous photo">
            <ArrowIcon />
          </button>
        )}

        <div key={index} className={`pl-slide ${slideClass}`}>
          {!loaded && !failed && <span className="pl-spinner" aria-hidden="true" />}
          {failed ? (
            <p className="pl-failed">This photo couldn&apos;t be loaded.</p>
          ) : (
            <img
              ref={imgRef}
              className={`pl-img ${loaded ? 'loaded' : ''} ${moving ? 'moving' : ''}`}
              style={imgStyle}
              src={item.src}
              alt={`Customer photo ${index + 1} of ${count}`}
              draggable={false}
              onLoad={() => setLoaded(true)}
              onError={() => setFailed(true)}
            />
          )}
        </div>

        {count > 1 && (
          <button type="button" className="pl-btn pl-nav pl-next" onClick={() => go(1)} aria-label="Next photo">
            <ArrowIcon />
          </button>
        )}

        {!hintGone && (
          <div className="pl-hint" aria-hidden="true">
            <span className="pl-hint-pointer">Scroll or double-click to zoom · ← → to browse · Esc to close</span>
            <span className="pl-hint-touch">Pinch to zoom · swipe to browse · swipe down to close</span>
          </div>
        )}
      </div>

      <div className="pl-bottom">
        <div className="pl-caption" dir="auto">
          <div className="pl-stars" aria-label={`${item.rating} out of 5 stars`}>
            {Array(5).fill(0).map((_, i) => <StarIcon key={i} style={{ opacity: i < item.rating ? 1 : 0.25 }} />)}
          </div>
          {item.comment && <p className="pl-comment">{item.comment}</p>}
          <span className="pl-name">{item.name}</span>
          {item.product && (
            <Link to={`/product/${item.product.slug}`} className="pl-shop" onClick={onClose}>
              Shop {item.product.name} <ArrowIcon />
            </Link>
          )}
        </div>

        {count > 1 && (
          <div className="pl-thumbs" ref={thumbsRef}>
            {items.map((it, i) => (
              <button
                key={`${it.src}-${i}`}
                type="button"
                className={`pl-thumb ${i === index ? 'active' : ''}`}
                onClick={() => select(i)}
                aria-label={`Show photo ${i + 1}`}
                aria-current={i === index ? 'true' : undefined}
              >
                <img src={it.src} alt="" loading="lazy" draggable={false} />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>,
    document.body
  )
}
