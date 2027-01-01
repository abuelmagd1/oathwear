import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { StarIcon } from '../../components/Icons'
import { useProducts } from '../../context/ProductsContext'
import { findProductById } from '../../data/products'

const TABS = [
  { key: 'pending', label: 'Pending' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'all', label: 'All' }
]

export default function AdminReviews() {
  const { products } = useProducts()
  const [reviews, setReviews] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [tab, setTab] = useState('pending')
  const [busyId, setBusyId] = useState(null)
  const [copied, setCopied] = useState(false)

  const reviewUrl = `${window.location.origin}/leave-review`
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=280x280&margin=10&data=${encodeURIComponent(reviewUrl)}`

  async function load() {
    setLoading(true)
    setError(null)
    const { data, error: fetchError } = await supabase.from('reviews').select('*').order('created_at', { ascending: false })
    if (fetchError) setError(fetchError.message)
    else setReviews(data)
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  async function setStatus(id, status) {
    setBusyId(id)
    const { error: updateError } = await supabase.from('reviews').update({ status }).eq('id', id)
    setBusyId(null)
    if (updateError) {
      alert(`Couldn't update this review: ${updateError.message}`)
      return
    }
    setReviews(prev => prev.map(r => r.id === id ? { ...r, status } : r))
  }

  async function handleDelete(review) {
    if (!window.confirm('Delete this review permanently? This can\'t be undone.')) return
    setBusyId(review.id)
    const { error: deleteError } = await supabase.from('reviews').delete().eq('id', review.id)
    setBusyId(null)
    if (deleteError) {
      alert(`Couldn't delete this review: ${deleteError.message}`)
      return
    }
    setReviews(prev => prev.filter(r => r.id !== review.id))
  }

  function handleCopy() {
    navigator.clipboard.writeText(reviewUrl).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  const pendingCount = reviews.filter(r => r.status === 'pending').length
  const visible = tab === 'all' ? reviews : reviews.filter(r => r.status === tab)

  return (
    <>
      <div className="admin-header-row">
        <h1>Reviews</h1>
      </div>

      <div className="admin-content-card" style={{ marginBottom: 32, maxWidth: 460 }}>
        <h4>Review Link &amp; QR Code</h4>
        <p style={{ color: 'var(--muted)', fontSize: 12.5, marginBottom: 16 }}>
          Print this QR code on your brand card — scanning it takes a customer straight to the review
          form. New submissions land here as "Pending" until you approve them.
        </p>
        <img src={qrUrl} alt="QR code linking to the review form" style={{ width: 160, height: 160, border: '1px solid var(--border)', marginBottom: 14 }} />
        <div className="admin-content-actions" style={{ marginTop: 0 }}>
          <button type="button" className="btn-line" onClick={handleCopy}>{copied ? 'Copied ✓' : 'Copy Link'}</button>
          <a href={qrUrl} download="oathwear-review-qr.png" className="btn-line" style={{ textAlign: 'center' }}>Download QR</a>
        </div>
      </div>

      {error && (
        <div className="notice-banner warning" style={{ marginBottom: 20 }}>
          <p>Couldn't load reviews: {error}</p>
          <button onClick={load}>Retry</button>
        </div>
      )}

      <div className="admin-review-tabs">
        {TABS.map(t => (
          <button
            key={t.key}
            className={`admin-review-tab ${tab === t.key ? 'active' : ''}`}
            onClick={() => setTab(t.key)}
          >
            {t.label}{t.key === 'pending' && pendingCount > 0 ? ` (${pendingCount})` : ''}
          </button>
        ))}
      </div>

      {loading ? (
        <p style={{ color: 'var(--muted)' }}>Loading…</p>
      ) : visible.length === 0 ? (
        <p style={{ color: 'var(--muted)' }}>No {tab === 'all' ? '' : tab} reviews.</p>
      ) : (
        <div className="admin-review-list">
          {visible.map(r => (
            <div className="admin-review-card" key={r.id}>
              <div className="admin-review-card-head">
                <div className="review-stars">{Array(r.rating).fill(0).map((_, j) => <StarIcon key={j} />)}</div>
                <span className={`admin-review-status ${r.status}`}>{r.status}</span>
              </div>
              {r.comment && <p className="admin-review-comment">"{r.comment}"</p>}
              {Array.isArray(r.images) && r.images.length > 0 && (
                <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                  {r.images.map((src, i) => (
                    <a key={i} href={src} target="_blank" rel="noopener noreferrer">
                      <img src={src} alt="" style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--border)' }} />
                    </a>
                  ))}
                </div>
              )}
              <div className="admin-review-meta">
                <b>{r.customer_name || 'Anonymous'}</b> · {new Date(r.created_at).toLocaleDateString()}
                {r.product_id && (() => {
                  const p = findProductById(products, r.product_id)
                  return p ? <> · <span style={{ color: 'var(--accent-strong)' }}>{p.name}</span></> : null
                })()}
              </div>
              <div className="admin-content-actions" style={{ marginTop: 14 }}>
                {r.status !== 'approved' && (
                  <button type="button" className="btn-line" disabled={busyId === r.id} onClick={() => setStatus(r.id, 'approved')}>Approve</button>
                )}
                {r.status !== 'rejected' && (
                  <button type="button" className="btn-line" disabled={busyId === r.id} onClick={() => setStatus(r.id, 'rejected')}>Reject</button>
                )}
                <button type="button" className="btn-line danger" disabled={busyId === r.id} onClick={() => handleDelete(r)}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  )
}