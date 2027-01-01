import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckIcon } from '../components/Icons'
import ReviewForm from '../components/ReviewForm'
import EditableText from '../components/EditableText'
import { useSiteContent } from '../context/SiteContentContext'
import { useImageOk } from '../hooks/useImageOk'
import BackButton from '../components/BackButton'
import heroPlaceholder from '../assets/hero-placeholder.png'

export default function LeaveReview() {
  const { getImageMeta } = useSiteContent()
  const adminPhoto = getImageMeta('review_visual')
  const [photoOk, , markPhotoFailed] = useImageOk(adminPhoto?.url)
  const visualUrl = (adminPhoto && photoOk) ? adminPhoto.url : heroPlaceholder
  const [submitted, setSubmitted] = useState(false)

  if (submitted) {
    return (
      <div className="wrap confirmation-wrap">
        <div className="confirm-check"><CheckIcon /></div>
        <h1><EditableText id="leavereview_thanks_title" fallback="Thank you." /></h1>
        <p><EditableText id="leavereview_thanks_sub" fallback="Your review has been submitted and is waiting on a quick check before it goes live — we appreciate you taking the time." /></p>
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap', marginTop: 40 }}>
          <Link to="/reviews" className="btn btn-primary">See all reviews</Link>
          <Link to="/" className="btn btn-outline">Back to Home</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="auth-split review-split">
      <div className="auth-split-form">
        <BackButton fallback="/" />
        <h1><EditableText id="leavereview_title" fallback="How was your set?" /></h1>
        <p className="sub"><EditableText id="leavereview_sub" fallback="Tell us what worked and what didn't — it helps the next shift pick the right fit" /></p>

        <ReviewForm onSubmitted={() => setSubmitted(true)} />
      </div>
      <div className="auth-split-visual">
        <img src={visualUrl} alt="OATHWEAR" onError={adminPhoto ? markPhotoFailed : undefined} />
      </div>
    </div>
  )
}