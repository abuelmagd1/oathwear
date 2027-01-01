import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { isSupabaseConfigured } from '../lib/supabaseClient'
import BackButton from '../components/BackButton'

export default function ForgotPassword() {
  const { resetPassword } = useAuth()
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    if (submitting) return
    const trimmed = email.trim()
    if (!trimmed || !/^\S+@\S+\.\S+$/.test(trimmed)) {
      setError('Enter a valid email address')
      return
    }
    setError('')
    setSubmitting(true)
    // Supabase intentionally never reveals whether an email is registered
    // (that would let someone enumerate real customer emails), so this
    // succeeds visually either way — matching Supabase's own behavior
    // rather than a fake message we made up.
    await resetPassword(trimmed)
    setSubmitting(false)
    setSent(true)
  }

  return (
    <div className="auth-wrap">
      <BackButton fallback="/login" />
      <h1>Reset your password.</h1>
      <p className="sub">We'll send a reset link to your email.</p>
      {sent ? (
        <div className="auth-note" style={{ borderColor: 'var(--accent-strong)', color: 'var(--foreground)' }} role="status">
          If an account exists for {email.trim()}, a reset link is on its way.
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate>
          {!isSupabaseConfigured && (
            <div className="auth-note" role="status" style={{ marginBottom: 24 }}>
              Backend isn't connected yet — add your Supabase credentials to .env.local to enable real accounts.
            </div>
          )}
          <div className="field">
            <label htmlFor="fp-email">Email</label>
            <input id="fp-email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} aria-invalid={!!error} disabled={!isSupabaseConfigured} />
            {error && <div className="field-error">{error}</div>}
          </div>
          <button className="btn btn-primary btn-block" disabled={submitting || !isSupabaseConfigured} aria-busy={submitting}>{submitting ? 'Sending…' : 'Send Reset Link'}</button>
        </form>
      )}
      <div className="auth-foot">
        <Link to="/login">Back to sign in</Link>
      </div>
    </div>
  )
}
