import { StarIcon } from './Icons'

// The "5.0 ★★★★★ Based on 3 reviews" block with a bar per star level and
// a call-to-action underneath. `action` is a slot so the caller decides
// what the button does (opens the popup on a product page, links to the
// form page elsewhere) without this component knowing about either.
//
// With no reviews yet there is nothing to summarise, so instead of a row
// of greyed-out stars and a 0-based readout it shows a short, direct
// invitation: what's missing, what to do, and how little effort it takes.
export default function ReviewsSummary({ reviews, action }) {
  const total = reviews.length
  const average = total ? reviews.reduce((sum, r) => sum + r.rating, 0) / total : 0
  const levels = [5, 4, 3, 2, 1].map(n => {
    const count = reviews.filter(r => r.rating === n).length
    return { n, count, pct: total ? Math.round((count / total) * 100) : 0 }
  })

  if (total === 0) {
    return (
      <div className="rs rs-empty">
        <div className="rs-empty-state">
          <span className="rs-empty-icon" aria-hidden="true"><StarIcon /></span>
          <h4 className="rs-empty-title">No reviews yet</h4>
          <p className="rs-empty-text">Be the first to share how it fit and how it held up on shift.</p>
          {action}
          <span className="rs-note">Rating takes one tap. Photos are optional.</span>
        </div>
      </div>
    )
  }

  return (
    <div className="rs">
      <div className="rs-score">
        <div className="rs-avg">{average.toFixed(1)}</div>
        <div className="rs-stars" aria-label={`${average.toFixed(1)} out of 5 stars`}>
          {[0, 1, 2, 3, 4].map(i => (
            <StarIcon key={i} style={{ opacity: i < Math.round(average) ? 1 : 0.22 }} />
          ))}
        </div>
        <div className="rs-count">
          {`Based on ${total} review${total === 1 ? '' : 's'}`}
        </div>
        {action}
      </div>

      <ul className="rs-bars" aria-label="Rating breakdown">
        {levels.map(({ n, count, pct }) => (
          <li key={n} className={count === 0 ? 'is-zero' : ''} title={`${count} review${count === 1 ? '' : 's'}`}>
            <span className="rs-bar-label">{n} star</span>
            <span className="rs-bar"><span style={{ width: `${pct}%` }} /></span>
            <span className="rs-bar-pct">{pct}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}