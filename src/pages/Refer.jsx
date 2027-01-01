import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabaseClient'
import BackButton from '../components/BackButton'

export default function Refer() {
  const { user } = useAuth()
  const [code, setCode] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [disabled, setDisabled] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!user) { setLoading(false); return }
    let cancelled = false
    async function load() {
      setLoading(true)
      const { data, error: rpcError } = await supabase.rpc('get_or_create_referral_code')
      if (cancelled) return
      if (rpcError) {
        if (/referral_disabled/.test(rpcError.message || '')) setDisabled(true)
        else setError(rpcError.message)
      } else {
        setCode(data)
      }
      setLoading(false)
    }
    load()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user])

  if (!user) {
    return (
      <div className="auth-wrap">
        <BackButton fallback="/" />
        <h1>Sign in to get your code.</h1>
        <p className="sub">Create an account (or sign in) to get a personal code you can share with friends.</p>
        <Link to="/login" className="btn btn-primary btn-block">Sign In</Link>
      </div>
    )
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard permission denied — the code is still right there on
      // screen to select and copy by hand, so this fails silently.
    }
  }

  function handleShare() {
    const message = `I've been shopping with OATHWEAR and thought you'd like it — use my code ${code} at checkout for 10% off your first order: ${window.location.origin}/shop`
    // No phone number in the wa.me link on purpose — this opens
    // WhatsApp's own contact picker so the person can choose which
    // friend to send it to, instead of only being able to message
    // the store's number.
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer')
  }

  return (
    <div className="wrap section" style={{ maxWidth: 560 }}>
      <BackButton fallback="/" />
      <span className="eyebrow">Refer a Friend</span>
      <h1 style={{ fontFamily: 'var(--display)', fontSize: 34, fontWeight: 500, margin: '14px 0 12px' }}>
        Share OATHWEAR — they save 10%.
      </h1>

      {loading ? (
        <p style={{ color: 'var(--muted)' }}>Loading…</p>
      ) : disabled ? (
        <p style={{ color: 'var(--muted)' }}>The referral program isn't available right now — check back soon.</p>
      ) : error ? (
        <p className="field-error">Couldn't load your code: {error}</p>
      ) : (
        <>
          <p style={{ color: 'var(--muted)', marginBottom: 30 }}>
            This is your personal code. Send it to a friend and they'll get 10% off their first order at checkout.
          </p>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', border: '1px solid var(--border)', padding: '18px 20px', marginBottom: 20 }}>
            <span style={{ fontFamily: 'var(--mono)', fontSize: 20, letterSpacing: '.06em', flex: 1 }}>{code}</span>
            <button className="btn-line" style={{ fontSize: 12 }} onClick={handleCopy}>{copied ? 'Copied!' : 'Copy'}</button>
          </div>
          <button className="btn btn-primary btn-block" onClick={handleShare}>Share on WhatsApp</button>
        </>
      )}
    </div>
  )
}
