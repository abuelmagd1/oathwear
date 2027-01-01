import { useState } from 'react'
import { Link } from 'react-router-dom'
import { StarIcon } from '../components/Icons'
import BackButton from '../components/BackButton'
import { useReviews } from '../context/ReviewsContext'
import EditableText from '../components/EditableText'
import { ReviewsGrid } from '../components/ReviewsCarousel'

// Buckets rather than one chip per star value: with a handful of reviews
// total, five separate 1-star-wide filters would mostly show "(0)" and
// clutter the bar. Grouping into Excellent/Average/Needs Work stays
// meaningful at any review count and matches how people actually think
// about ratings ("show me the bad ones") rather than a specific number.
const FILTERS = [
  { id: 'all', label: 'All', test: () => true },
  { id: 'photos', label: 'With Photos', test: r => Array.isArray(r.images) && r.images.length > 0 },
  { id: 'good', label: 'Excellent (4-5★)', test: r => r.rating >= 4 },
  { id: 'avg', label: 'Average (3★)', test: r => r.rating === 3 },
  { id: 'poor', label: 'Needs Work (1-2★)', test: r => r.rating <= 2 }
]

export default function Reviews() {
  const { reviews, loading, average } = useReviews()
  const [filter, setFilter] = useState('all')

  const counts = Object.fromEntries(FILTERS.map(f => [f.id, reviews.filter(f.test).length]))
  const activeFilter = FILTERS.find(f => f.id === filter) || FILTERS[0]
  const filteredReviews = reviews.filter(activeFilter.test)

  return (
    <>
      <div className="page-header">
        <div className="wrap">
          <BackButton fallback="/" />
          <div className="breadcrumb"><Link to="/">Home</Link> / <span>Reviews</span></div>
          <h1><EditableText id="reviews_header_title" fallback="What the shift says." /></h1>
          <p><EditableText id="reviews_header_sub" fallback="Real feedback from people who wear OATHWEAR on twelve-hour shifts, unedited." /></p>
          {!loading && reviews.length > 0 && (
            <div className="reviews-summary">
              <div className="review-stars">{Array(5).fill(0).map((_, i) => <StarIcon key={i} style={{ opacity: i < Math.round(average) ? 1 : .25 }} />)}</div>
              <span>{average.toFixed(1)} average · {reviews.length} review{reviews.length === 1 ? '' : 's'}</span>
            </div>
          )}
          <Link to="/leave-review" className="btn btn-outline" style={{ marginTop: 24 }}>Leave a Review</Link>
        </div>
      </div>

      <div className="wrap section">
        {loading ? (
          <p style={{ color: 'var(--muted)' }}>Loading reviews…</p>
        ) : reviews.length === 0 ? (
          <div className="empty-state">
            <h2><EditableText id="reviews_empty_title" fallback="No reviews yet" /></h2>
            <p><EditableText id="reviews_empty_sub" fallback="Be the first to share how your set held up." /></p>
            <Link to="/leave-review" className="btn btn-primary">Leave a Review</Link>
          </div>
        ) : (
          <>
            <div className="review-filter-bar" role="tablist" aria-label="Filter reviews by rating">
              {FILTERS.map(f => (
                <button
                  key={f.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === f.id}
                  className={`review-filter-chip ${filter === f.id ? 'active' : ''}`}
                  disabled={f.id !== 'all' && counts[f.id] === 0}
                  onClick={() => setFilter(f.id)}
                >
                  {f.label} <span className="review-filter-count">({counts[f.id]})</span>
                </button>
              ))}
            </div>

            {filteredReviews.length === 0 ? (
              <p style={{ color: 'var(--muted)', marginTop: 30 }}>No reviews in this range yet.</p>
            ) : (
              <ReviewsGrid reviews={filteredReviews} />
            )}
          </>
        )}
      </div>
    </>
  )
}
