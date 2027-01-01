import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { isSupabaseConfigured } from '../lib/supabaseClient'
import { useSiteContent } from '../context/SiteContentContext'
import { useImageOk } from '../hooks/useImageOk'
import heroPlaceholder from '../assets/hero-placeholder.png'

const emptyForm = { name: '', whatsapp: '', email: '', address: '', password: '' }

function friendlyAuthError(message) {
  if (!message) return 'Something went wrong — please try again.'
  if (/already registered|already exists/i.test(message)) return 'An account with this email already exists — try signing in instead.'
  if (/rate limit|too many requests/i.test(message)) return 'Too many attempts — please wait a moment and try again.'
  if (/fetch|network/i.test(message)) return "Couldn't reach the server — check your connection and try again."
  if (/password/i.test(message) && /weak|short|characters/i.test(message)) return 'Please choose a stronger password (at least 8 characters).'
  return message
}

export default function Register() {
  const { signUp } = useAuth()
  const navigate = useNavigate()
  const { getImageMeta } = useSiteContent()
  const adminPhoto = getImageMeta('auth_register_visual')
  const [photoOk, , markPhotoFailed] = useImageOk(adminPhoto?.url)
  const visualUrl = (adminPhoto && photoOk) ? adminPhoto.url : heroPlaceholder
  const [form, setForm] = useState(emptyForm)
  const [errors, setErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [needsConfirmation, setNeedsConfirmation] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  function update(field, value) {
    setForm(f => ({ ...f, [field]: value }))
    if (errors[field]) setErrors(e => ({ ...e, [field]: null }))
  }

  function validate() {
    const next = {}
    if (!form.name.trim()) next.name = 'Required'
    if (!form.whatsapp.trim()) next.whatsapp = 'Required'
    else if (!/^\+?[0-9\s-]{8,15}$/.test(form.whatsapp.trim())) next.whatsapp = 'Enter a valid phone number'
    if (!form.email.trim()) next.email = 'Required'
    else if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) next.email = 'Enter a valid email address'
    if (!form.address.trim()) next.address = 'Required'
    else if (form.address.trim().length < 10) next.address = 'Add more detail — street, building, area, city'
    if (!form.password) next.password = 'Required'
    else if (form.password.length < 8) next.password = 'Use at least 8 characters'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (submitting) return
    if (!validate()) return
    setSubmitting(true)
    const { data, error } = await signUp(form.email.trim(), form.password, {
      full_name: form.name.trim(),
      whatsapp: form.whatsapp.trim(),
      address: form.address.trim()
    })
    setSubmitting(false)
    if (error) {
      setErrors({ form: friendlyAuthError(error.message) })
      return
    }
    if (!data?.session) {
      setNeedsConfirmation(true)
    } else {
      navigate('/', { replace: true })
    }
  }

  if (needsConfirmation) {
    return (
      <div className="auth-wrap">
        <h1>Check your email.</h1>
        <p className="sub">We sent a confirmation link to {form.email.trim()}. Click it to activate your account, then sign in.</p>
        <Link to="/login" className="btn btn-primary btn-block">Back to Sign In</Link>
      </div>
    )
  }

  return (
    <div className="auth-split auth-split-reverse">
      <div className="auth-split-form">
        <Link to="/" className="auth-brand">
          <img src="/logo-mark-dark.png" alt="OATHWEAR" />
        </Link>
        <h1>Create your account</h1>
        <p className="sub">Sign in to manage orders, addresses, and your wishlist.</p>

        {!isSupabaseConfigured && (
          <div className="auth-note" role="status" style={{ marginBottom: 24 }}>
            Backend isn't connected yet — add your Supabase credentials to .env.local to enable real accounts.
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="rg-name">Full Name</label>
            <input id="rg-name" autoComplete="name" value={form.name} onChange={e => update('name', e.target.value)} maxLength={120} aria-invalid={!!errors.name} disabled={!isSupabaseConfigured} />
            {errors.name && <div className="field-error">{errors.name}</div>}
          </div>
          <div className="field">
            <label htmlFor="rg-whatsapp">WhatsApp Number</label>
            <input id="rg-whatsapp" type="tel" inputMode="tel" autoComplete="tel" placeholder="01xxxxxxxxx" value={form.whatsapp} onChange={e => update('whatsapp', e.target.value)} maxLength={20} aria-invalid={!!errors.whatsapp} disabled={!isSupabaseConfigured} />
            {errors.whatsapp && <div className="field-error">{errors.whatsapp}</div>}
          </div>
          <div className="field">
            <label htmlFor="rg-email">Email</label>
            <input id="rg-email" type="email" autoComplete="email" value={form.email} onChange={e => update('email', e.target.value)} aria-invalid={!!errors.email} disabled={!isSupabaseConfigured} />
            {errors.email && <div className="field-error">{errors.email}</div>}
          </div>
          <div className="field">
            <label htmlFor="rg-address">Address (street, building, floor, area, city)</label>
            <textarea id="rg-address" rows="3" value={form.address} onChange={e => update('address', e.target.value)} maxLength={400} aria-invalid={!!errors.address} disabled={!isSupabaseConfigured} />
            {errors.address && <div className="field-error">{errors.address}</div>}
          </div>
          <div className="field">
            <label htmlFor="rg-password">Password</label>
            <div style={{ position: 'relative' }}>
              <input
                id="rg-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={form.password}
                onChange={e => update('password', e.target.value)}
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
          <button className="btn btn-primary btn-block" disabled={submitting || !isSupabaseConfigured} aria-busy={submitting}>{submitting ? 'Creating Account?' : 'Sign up'}</button>
          {errors.form && <div className="auth-note" role="alert">{errors.form}</div>}
        </form>
        <div className="auth-foot">
          Already have account? <Link to="/login">Sign in</Link>
        </div>
      </div>
      <div className="auth-split-visual">
        <img src={visualUrl} alt="OATHWEAR" onError={adminPhoto ? markPhotoFailed : undefined} />
      </div>
    </div>
  )
}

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
