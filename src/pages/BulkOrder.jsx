import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { BRAND_WHATSAPP } from '../data/brandLinks'
import { supabase } from '../lib/supabaseClient'
import BackButton from '../components/BackButton'
import EditableText from '../components/EditableText'

export default function BulkOrder() {
  const [form, setForm] = useState({ name: '', organization: '', phone: '', quantity: '', details: '' })
  const [errors, setErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  // Same reasoning as Checkout's submittingRef: a fast double-tap fires
  // both click handlers before React re-renders the disabled button, so
  // the `submitting` state alone can't stop a duplicate submit.
  const submittingRef = useRef(false)

  function update(field, value) {
    setForm(f => ({ ...f, [field]: value }))
    if (errors[field]) setErrors(e => ({ ...e, [field]: null }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (submittingRef.current) return
    const next = {}
    if (!form.name.trim()) next.name = 'Required'
    if (!form.phone.trim()) next.phone = 'Required'
    else if (!/^\+?[0-9\s-]{8,15}$/.test(form.phone.trim())) next.phone = 'Enter a valid phone number'
    if (!form.quantity.trim()) next.quantity = 'Required'
    setErrors(next)
    if (Object.keys(next).length > 0) return

    submittingRef.current = true
    setSubmitting(true)
    setSaveFailed(false)

    // Open the WhatsApp tab synchronously, inside this same click —
    // before the `await` below. Safari (and some other browsers) only
    // allow window.open() to bypass the popup blocker when it happens as
    // the direct, immediate result of a user gesture; once this function
    // has awaited anything, a later window.open() call is no longer
    // considered part of that gesture and gets silently blocked. Opening
    // a blank tab right away and pointing it at the real URL once the
    // message is ready keeps it tied to the click either way.
    const whatsappTab = window.open('', '_blank', 'noopener,noreferrer')

    // Saved alongside opening WhatsApp — not instead of it. WhatsApp stays
    // the actual conversation, same as before; this just means the
    // request also lands in Admin > Bulk Orders so it can't quietly get
    // lost in a WhatsApp thread if nobody replies right away.
    const { error } = await supabase.from('bulk_order_requests').insert({
      name: form.name.trim(),
      organization: form.organization.trim() || null,
      phone: form.phone.trim(),
      quantity: form.quantity.trim(),
      details: form.details.trim() || null
    })
    if (error) {
      // WhatsApp is still the real conversation and still opens below —
      // this only affects the Admin > Bulk Orders backup copy, so it's a
      // notice, not a blocker. Silently swallowing it here would mean
      // the exact "quietly lost" failure this feature exists to prevent.
      console.error('[OATHWEAR] Failed to save bulk order request:', error)
      setSaveFailed(true)
    }

    const message = [
      `Hi! I'd like to request bulk pricing.`,
      `Name: ${form.name.trim()}`,
      form.organization.trim() ? `Clinic/Organization: ${form.organization.trim()}` : null,
      `Phone: ${form.phone.trim()}`,
      `Estimated quantity: ${form.quantity.trim()}`,
      form.details.trim() ? `Details: ${form.details.trim()}` : null
    ].filter(Boolean).join('\n')

    const url = `${BRAND_WHATSAPP}?text=${encodeURIComponent(message)}`
    if (whatsappTab) whatsappTab.location.href = url
    else window.open(url, '_blank', 'noopener,noreferrer') // blocked anyway if this is also blocked, but worth trying

    setSubmitting(false)
    submittingRef.current = false
  }

  return (
    <div className="wrap review-form-wrap">
      <BackButton fallback="/" />
      <div className="review-form-head">
        <span className="eyebrow"><EditableText id="bulk_eyebrow" fallback="OATHWEAR / Wholesale" /></span>
        <h1><EditableText id="bulk_title" fallback="Bulk & Clinic Pricing" /></h1>
        <p><EditableText id="bulk_sub" fallback="Outfitting a clinic, hospital department, or team? Tell us what you need and we'll follow up on WhatsApp with pricing." /></p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="review-form">
        <div className="field-grid-2">
          <div className="field">
            <label htmlFor="bo-name">Your Name</label>
            <input id="bo-name" value={form.name} onChange={e => update('name', e.target.value)} />
            {errors.name && <div className="field-error">{errors.name}</div>}
          </div>
          <div className="field">
            <label htmlFor="bo-org">Clinic / Organization (optional)</label>
            <input id="bo-org" value={form.organization} onChange={e => update('organization', e.target.value)} />
          </div>
        </div>
        <div className="field-grid-2">
          <div className="field">
            <label htmlFor="bo-phone">Phone / WhatsApp</label>
            <input id="bo-phone" type="tel" value={form.phone} onChange={e => update('phone', e.target.value)} placeholder="01xxxxxxxxx" />
            {errors.phone && <div className="field-error">{errors.phone}</div>}
          </div>
          <div className="field">
            <label htmlFor="bo-qty">Estimated Quantity</label>
            <input id="bo-qty" value={form.quantity} onChange={e => update('quantity', e.target.value)} placeholder="e.g. 20 sets" />
            {errors.quantity && <div className="field-error">{errors.quantity}</div>}
          </div>
        </div>
        <div className="field">
          <label htmlFor="bo-details">Details (optional)</label>
          <textarea id="bo-details" rows="4" value={form.details} onChange={e => update('details', e.target.value)} placeholder="Colors, sizes, timeline — anything that helps us quote accurately." />
        </div>

        <button className="btn btn-primary" disabled={submitting} aria-busy={submitting}>
          {submitting ? 'Saving…' : <EditableText id="bulk_submit_btn" fallback="Continue on WhatsApp" />}
        </button>
        {saveFailed && (
          <p className="field-error" role="alert" style={{ textAlign: 'center', marginTop: 12 }}>
            We couldn't save a backup copy of this request, but WhatsApp opened — please make sure to send your message there.
          </p>
        )}
        <p style={{ fontFamily: 'var(--mono)', fontSize: 10.5, color: 'var(--muted)', marginTop: 16, textAlign: 'center' }}>
          <EditableText id="bulk_whatsapp_note" fallback="This opens WhatsApp with your details pre-filled — nothing is sent until you do." />
        </p>
      </form>

      <div style={{ marginTop: 32 }}>
        <Link to="/shop" className="btn btn-outline">Browse Sets Instead</Link>
      </div>
    </div>
  )
}