import { Link } from 'react-router-dom'
import BackButton from '../components/BackButton'
import EditableText from '../components/EditableText'

export default function NotFound() {
  return (
    <div className="wrap not-found">
      <BackButton fallback="/" />
      <h1>404</h1>
      <p><EditableText id="notfound_sub" fallback="This page hasn't shipped yet." /></p>
      <Link to="/" className="btn btn-primary">Back to Home</Link>
    </div>
  )
}
