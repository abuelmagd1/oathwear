import { useNavigate } from 'react-router-dom'
import { ArrowIcon } from './Icons'

// Goes to wherever the person actually came from. If this is the first
// entry in the tab's history (a direct link, a refresh, a new tab), there's
// nothing in-app to go back to, so it falls back to a safe default instead
// of leaving the site or doing nothing.
export default function BackButton({ fallback = '/', label = 'Back' }) {
  const navigate = useNavigate()

  function handleClick() {
    const idx = window.history.state?.idx
    if (idx === 0 || idx === undefined) {
      navigate(fallback)
    } else {
      navigate(-1)
    }
  }

  return (
    <button type="button" className="back-link" onClick={handleClick}>
      <ArrowIcon style={{ transform: 'rotate(180deg)' }} /> {label}
    </button>
  )
}
