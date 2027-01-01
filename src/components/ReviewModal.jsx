import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CloseIcon, CheckIcon } from './Icons'
import ReviewForm from './ReviewForm'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { productImages } from '../data/products'

// "Write a review" popup for a product page. The customer never leaves
// the page they're on, and the product is already chosen — shown at the
// top so it's obvious what they're reviewing.
//
// The form stays mounted while the popup is closed, so an accidental
// close (tap outside, Escape) doesn't throw away a half-written review;
// it's only reset the next time the popup opens after a successful send.
export default function ReviewModal({ open, onClose, product }) {
  const panelRef = useFocusTrap(open)
  const [done, setDone] = useState(false)
  const [formKey, setFormKey] = useState(0)
  const photo = product ? productImages(product, product.colors?.[0])[0] : null

  useEffect(() => {
    if (open && done) { setDone(false); setFormKey(k => k + 1) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (!open) return
    function onKeyDown(e) { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKeyDown)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = prevOverflow
    }
  }, [open, onClose])

  return (
    <div className={`modal-scrim rm-scrim ${open ? 'open' : ''}`} onClick={onClose} inert={open ? undefined : ''}>
      <div className="modal-panel rm-panel" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Write a review" ref={panelRef}>
        <button className="modal-close" onClick={onClose} aria-label="Close"><CloseIcon /></button>

        {done ? (
          <div className="rm-thanks">
            <div className="confirm-check"><CheckIcon /></div>
            <h2>Thank you.</h2>
            <p>
              Your review{product ? <> of <b>{product.name}</b></> : ''} is waiting on a quick check.
              Once it's approved it will appear here on the product page and on the main reviews page.
            </p>
            <div className="rm-thanks-actions">
              <button type="button" className="btn btn-primary" onClick={onClose}>Done</button>
              <Link to="/reviews" className="btn btn-outline" onClick={onClose}>See all reviews</Link>
            </div>
          </div>
        ) : (
          <>
            <span className="eyebrow">Write a review</span>
            {product && (
              <div className="rm-head">
                <span className="rm-head-thumb">{photo ? <img src={photo.url} alt="" /> : null}</span>
                <span className="rm-head-text">
                  <small>You're reviewing</small>
                  <b>{product.name}</b>
                </span>
              </div>
            )}
            <ReviewForm
              key={formKey}
              productId={product?.id ?? null}
              lockProduct={!!product}
              onSubmitted={() => setDone(true)}
            />
          </>
        )}
      </div>
    </div>
  )
}
