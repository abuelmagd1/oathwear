import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { isSupabaseConfigured } from '../lib/supabaseClient'
import { useSiteContent } from '../context/SiteContentContext'
import { useImageOk } from '../hooks/useImageOk'
import heroPlaceholder from '../assets/hero-placeholder.png'


// Maps the raw error Supabase Auth returns to something a customer can
// actually act on — the default messages for these are either jargon
// ("Invalid login credentials" hides whether it was the email or
// password) or a raw network exception ("Failed to fetch") that reads
// like the site is broken rather than "check your connection."
function friendlyAuthError(message) {
  if (!message) return 'Something went wrong — please try again.'
  if (message === 'Invalid login credentials') return 'Incorrect email or password.'
  if (/email not confirmed/i.test(message)) return 'Please confirm your email first — check your inbox for the confirmation link.'
  if (/rate limit|too many requests/i.test(message)) return 'Too many attempts — please wait a moment and try again.'
  if (/fetch|network/i.test(message)) return "Couldn't reach the server — check your connection and try again."
  return message
}

export default function Login() {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const { getImageMeta } = useSiteContent()
  const adminPhoto = getImageMeta('auth_login_visual')
  const [photoOk, , markPhotoFailed] = useImageOk(adminPhoto?.url)
  const visualUrl = (adminPhoto && photoOk) ? adminPhoto.url : heroPlaceholder
  const [form, setForm] = useState({ email: '', password: '' })
  const [errors, setErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  function validate() {
    const next = {}
    if (!form.email.trim()) next.email = 'Required'
    else if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) next.email = 'Enter a valid email address'
    if (!form.password) next.password = 'Required'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (submitting) return
    if (!validate()) return
    setSubmitting(true)
    const { error } = await signIn(form.email.trim(), form.password)
    setSubmitting(false)
    if (error) {
      setErrors({ form: friendlyAuthError(error.message) })
      return
    }
    const redirectTo = location.state?.from || '/'
    navigate(redirectTo, { replace: true })
  }

  return (
    <div className="auth-split">
      <div className="auth-split-visual">
        <img src={visualUrl} alt="OATHWEAR" onError={adminPhoto ? markPhotoFailed : undefined} />
      </div>
      <div className="auth-split-form">
        <Link to="/" className="auth-brand">
          <img src="/logo-mark-dark.png" alt="OATHWEAR" />
        </Link>
        <h1>Sign in to OATH WEAR</h1>
        <p className="sub">Sign in to manage orders, addresses, and your wishlist.</p>

        {!isSupabaseConfigured && (
          <div className="auth-note" role="status" style={{ marginBottom: 24 }}>
            Backend isn't connected yet — add your Supabase credentials to .env.local to enable real accounts.
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="lg-email">Email</label>
            <input id="lg-email" type="email" autoComplete="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} aria-invalid={!!errors.email} disabled={!isSupabaseConfigured} />
            {errors.email && <div className="field-error">{errors.email}</div>}
          </div>
          <div className="field">
            <label htmlFor="lg-password">Password</label>
            <div style={{ position: 'relative' }}>
              <input
                id="lg-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={form.password}
                onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                aria-invalid={!!errors.password}
                disabled={!isSupabaseConfigured}
                style={{ paddingRight: 96 }}
              />
              <button
                type="button"
                onClick={() => setShowPassword(s => !s)}
                disabled={!isSupabaseConfigured}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                className="pw-toggle"
              >
                <EyeIcon off={showPassword} />
                <span>{showPassword ? 'Hide' : 'Show'}</span>
              </button>
            </div>
            {errors.password && <div className="field-error">{errors.password}</div>}
          </div>
          <button className="btn btn-primary btn-block" disabled={submitting || !isSupabaseConfigured} aria-busy={submitting}>{submitting ? 'Signing In…' : 'Sign in'}</button>
          {errors.form && <div className="auth-note" role="alert">{errors.form}</div>}
        </form>
        <div className="auth-foot">
          New here? <Link to="/register">Sign up</Link>
        </div>
      </div>
    </div>
  )
}

// An eye, with a strike-through once the password is visible — a plain
// row of dots read as decoration, not as a control you could press.
function EyeIcon({ off }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1.8 12S5.5 5 12 5s10.2 7 10.2 7-3.7 7-10.2 7S1.8 12 1.8 12Z" />
      <circle cx="12" cy="12" r="3.1" />
      {off && <line x1="3" y1="21" x2="21" y2="3" />}
    </svg>
  )
}