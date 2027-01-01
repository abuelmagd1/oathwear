import { useEffect, useRef, useState } from 'react'
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient'
import { uploadReviewImage, validateImageFile } from '../lib/uploadImage'
import { StarIcon, CloseIcon } from './Icons'
import { useAuth } from '../context/AuthContext'
import { useProducts } from '../context/ProductsContext'
import { findProductById } from '../data/products'

const MAX_PHOTOS = 4
// Must match the allowed_mime_types of the 'review-images' bucket, so a
// wrong file type is rejected the moment it's picked — with a clear
// message — instead of failing at upload time with a storage error.
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const RATING_WORDS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent']

const CameraIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 8h3l1.5-2h7L17 8h3v11H4z" />
    <circle cx="12" cy="13" r="3.5" />
  </svg>
)

// One form, used in two places: the popup opened from a product page
// (product locked in — the customer never has to pick it) and the
// standalone /leave-review page, where every review is a general
// OATHWEAR review (no product attached). All the submit logic — photo
// upload first, then the row — lives here so the two can't drift apart.
export default function ReviewForm({ productId = null, lockProduct = false, onSubmitted }) {
  const { user } = useAuth()
  const { products } = useProducts()

  const [selectedProduct, setSelectedProduct] = useState(productId)
  const [rating, setRating] = useState(0)
  const [hoverRating, setHoverRating] = useState(0)
  const [name, setName] = useState(user?.user_metadata?.full_name || '')
  const [comment, setComment] = useState('')
  // { id, file, preview, url } — `url` is filled in once that photo has
  // uploaded, so if a later step fails and the customer retries, photos
  // that already made it up aren't uploaded a second time.
  const [photos, setPhotos] = useState([])
  const [dragOver, setDragOver] = useState(false)
  const [phase, setPhase] = useState('idle') // idle | uploading | saving
  const [error, setError] = useState('')
  const [photoError, setPhotoError] = useState('')

  const fileRef = useRef(null)
  const ratingRef = useRef(null)
  const nameRef = useRef(null)
  const photosRef = useRef(photos)
  photosRef.current = photos
  const nameTouched = useRef(false)
  const busy = phase !== 'idle'

  // Keep in sync when the page is opened with a different ?product=, or
  // the popup is opened for another product.
  useEffect(() => { setSelectedProduct(productId) }, [productId])

  // Pre-fill the name for signed-in customers (the session can finish
  // loading after this form has already mounted), unless they've already
  // started typing their own.
  useEffect(() => {
    const full = user?.user_metadata?.full_name
    if (full && !nameTouched.current) setName(full)
  }, [user])

  // Preview URLs are blob: URLs — release them when the form goes away.
  useEffect(() => () => {
    photosRef.current.forEach(p => URL.revokeObjectURL(p.preview))
  }, [])

  function addFiles(fileList) {
    const incoming = Array.from(fileList || [])
    if (fileRef.current) fileRef.current.value = '' // lets the same file be picked again later
    if (!incoming.length) return

    let problem = ''
    const accepted = []
    let room = MAX_PHOTOS - photosRef.current.length
    for (const file of incoming) {
      if (room <= 0) { problem = `You can add up to ${MAX_PHOTOS} photos.`; break }
      if (!ALLOWED_TYPES.includes(file.type)) {
        problem = `"${file.name}" isn't supported — please use a JPG, PNG or WEBP photo.`
        continue
      }
      try { validateImageFile(file) } catch (err) { problem = err.message; continue }
      accepted.push({ id: crypto.randomUUID(), file, preview: URL.createObjectURL(file), url: null })
      room--
    }
    if (accepted.length) setPhotos(prev => [...prev, ...accepted])
    setPhotoError(problem)
  }

  function removePhoto(id) {
    setPhotos(prev => {
      const target = prev.find(p => p.id === id)
      if (target) URL.revokeObjectURL(target.preview)
      return prev.filter(p => p.id !== id)
    })
    setPhotoError('')
  }

  function onDrop(e) {
    e.preventDefault()
    setDragOver(false)
    if (!busy) addFiles(e.dataTransfer.files)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (busy) return
    if (rating === 0) {
      setError('Please choose a star rating.')
      // The error sits next to the stars, which can be scrolled out of view
      // (especially in the phone bottom sheet) by the time Submit is tapped —
      // so it looked like nothing happened. Bring the stars into view.
      ratingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      ratingRef.current?.querySelector('.star-pick')?.focus({ preventScroll: true })
      return
    }
    if (!name.trim()) {
      setError('Please enter your name.')
      nameRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      nameRef.current?.focus({ preventScroll: true })
      return
    }
    setError('')

    const validProduct = lockProduct && selectedProduct && findProductById(products, selectedProduct) ? selectedProduct : null

    try {
      if (!isSupabaseConfigured) {
        setPhase('saving')
        await new Promise(resolve => setTimeout(resolve, 500))
        onSubmitted?.({ productId: validProduct })
        return
      }

      // 1) Photos first. allSettled (not all) so the ones that DID upload
      //    are remembered even when one of them fails.
      const current = photosRef.current
      let urls = current.map(p => p.url)
      if (current.some(p => !p.url)) {
        setPhase('uploading')
        const results = await Promise.allSettled(
          current.map(p => (p.url ? Promise.resolve(p.url) : uploadReviewImage(p.file)))
        )
        urls = results.map(r => (r.status === 'fulfilled' ? r.value : null))
        setPhotos(current.map((p, i) => ({ ...p, url: urls[i] })))
        if (urls.some(u => !u)) {
          setError("One of your photos didn't upload. Remove it or tap Submit again to retry.")
          setPhase('idle')
          return
        }
      }

      // 2) Then the review itself. New reviews always start as 'pending' —
      //    they only show on the site once approved from the admin panel.
      setPhase('saving')
      const { error: insertError } = await supabase.from('reviews').insert({
        rating,
        comment: comment.trim() || null,
        customer_name: name.trim(),
        product_id: validProduct,
        images: urls,
        status: 'pending'
      })
      if (insertError) throw insertError

      onSubmitted?.({ productId: validProduct })
    } catch (err) {
      console.error('[OATHWEAR] Review submit failed:', err)
      setError("We couldn't submit your review — please try again.")
      setPhase('idle')
    }
  }

  const shownRating = hoverRating || rating

  return (
    <form className="rf" onSubmit={handleSubmit} noValidate>
      <div className="field" ref={ratingRef}>
        <label id="rf-rating-label">Your Rating <span className="rf-optional">(required)</span></label>
        <div className="rf-rating-row">
          <div className="star-picker" role="radiogroup" aria-labelledby="rf-rating-label">
            {[1, 2, 3, 4, 5].map(n => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                aria-label={`${n} star${n > 1 ? 's' : ''}`}
                className={`star-pick ${shownRating >= n ? 'filled' : ''}`}
                onMouseEnter={() => setHoverRating(n)}
                onMouseLeave={() => setHoverRating(0)}
                onClick={() => { setRating(n); setError('') }}
              >
                <StarIcon />
              </button>
            ))}
          </div>
          <span className="rf-rating-word" aria-live="polite">{RATING_WORDS[shownRating]}</span>
        </div>
        {error && rating === 0 && <div className="field-error" role="alert">{error}</div>}
      </div>

      <div className="field">
        <label htmlFor="rf-comment">Your Review <span className="rf-optional">(optional)</span></label>
        <textarea
          id="rf-comment"
          rows="4"
          value={comment}
          onChange={e => setComment(e.target.value)}
          maxLength={600}
          placeholder="How did it fit? How did it hold up on shift?"
        />
        <div className="rf-counter">{comment.length}/600</div>
      </div>

      <div className="field">
        <label>Add Photos <span className="rf-optional">(optional)</span></label>
        <div
          className={`rf-photos ${dragOver ? 'dragover' : ''}`}
          onDragOver={e => { e.preventDefault(); if (!busy) setDragOver(true) }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
        >
          {photos.map(p => (
            <div className={`rf-photo ${phase === 'uploading' && !p.url ? 'uploading' : ''}`} key={p.id}>
              <img src={p.preview} alt="Your photo" />
              {!busy && (
                <button type="button" onClick={() => removePhoto(p.id)} aria-label="Remove photo"><CloseIcon /></button>
              )}
            </div>
          ))}
          {photos.length < MAX_PHOTOS && (
            <button type="button" className="rf-photo-add" onClick={() => fileRef.current?.click()} disabled={busy}>
              <CameraIcon />
              <span>{photos.length ? 'Add' : 'Add photo'}</span>
            </button>
          )}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept={ALLOWED_TYPES.join(',')}
          multiple
          hidden
          onChange={e => addFiles(e.target.files)}
        />
        <div className="rf-hint">Up to {MAX_PHOTOS} photos · JPG, PNG or WEBP</div>
        {photoError && <div className="field-error">{photoError}</div>}
      </div>

      <div className="field">
        <label htmlFor="rf-name">Your Name <span className="rf-optional">(required)</span></label>
        <input
          id="rf-name"
          ref={nameRef}
          value={name}
          onChange={e => { nameTouched.current = true; setName(e.target.value); if (error) setError('') }}
          maxLength={80}
          placeholder="e.g. J. Alvarez, RN"
        />
        {error && rating !== 0 && !name.trim() && <div className="field-error" role="alert">{error}</div>}
      </div>

      {error && rating !== 0 && name.trim() && <div className="field-error" role="alert" style={{ marginTop: -8, marginBottom: 14 }}>{error}</div>}

      <button className="btn btn-primary btn-block" disabled={busy} aria-busy={busy}>
        {phase === 'uploading' ? 'Uploading photos…' : phase === 'saving' ? 'Submitting…' : 'Submit Review'}
      </button>
    </form>
  )
}