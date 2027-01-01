import { Link } from 'react-router-dom'
import BackButton from '../components/BackButton'
import { useState } from 'react'
import Reveal from '../components/Reveal'
import EditableText from '../components/EditableText'
import { BRAND_WHATSAPP } from '../data/brandLinks'
import { FaWhatsapp } from 'react-icons/fa'

const emptyForm = { name: '', email: '', subject: '', message: '' }

export default function Contact() {
  const [form, setForm] = useState(emptyForm)
  const [errors, setErrors] = useState({})
  const [blocked, setBlocked] = useState(false)

  function update(field, value) {
    setForm(f => ({ ...f, [field]: value }))
    if (errors[field]) setErrors(e => ({ ...e, [field]: null }))
  }

  function validate() {
    const next = {}
    if (!form.name.trim()) next.name = 'Required'
    if (!form.email.trim()) next.email = 'Required'
    else if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) next.email = 'Enter a valid email address'
    if (!form.message.trim()) next.message = 'Required'
    else if (form.message.trim().length < 10) next.message = 'Tell us a bit more (at least 10 characters)'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  // Opens WhatsApp with everything the customer typed pre-filled, rather
  // than "sending" the form somewhere on the site's own backend — there
  // was no backend behind it before (it just faked a success message
  // after a timeout and dropped the message on the floor). This way the
  // only "sent" that ever happens is a real WhatsApp message, and the
  // customer sees exactly that happen instead of being told to trust it.
  function handleSubmit(e) {
    e.preventDefault()
    if (!validate()) return
    const lines = [
      `Name: ${form.name.trim()}`,
      `Email: ${form.email.trim()}`,
      form.subject.trim() ? `Subject: ${form.subject.trim()}` : null,
      '',
      form.message.trim()
    ].filter(line => line !== null)
    const text = encodeURIComponent(lines.join('\n'))
    const win = window.open(`${BRAND_WHATSAPP}?text=${text}`, '_blank', 'noopener,noreferrer')
    // Only clear what they typed once the tab actually opened — if a
    // popup blocker caught it (win is null), leave the form filled in
    // and tell them, instead of silently discarding their message with
    // no way to get it back.
    if (win) {
      setForm(emptyForm)
      setBlocked(false)
    } else {
      setBlocked(true)
    }
  }

  return (
    <>
      <div className="page-header">
        <div className="wrap">
          <BackButton fallback="/" />
          <div className="breadcrumb"><Link to="/">Home</Link> / <span>Contact</span></div>
          <h1><EditableText id="contact_header_title" fallback="Get in Touch" /></h1>
          <p><EditableText id="contact_header_sub" fallback="Questions about sizing, an order, or a bulk request for your department — fill this in and we'll open WhatsApp with your message ready to send." /></p>
        </div>
      </div>

      <div className="wrap section" style={{ maxWidth: 560 }}>
        <Reveal as="form" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="ct-name">Name</label>
            <input id="ct-name" value={form.name} onChange={e => update('name', e.target.value)} maxLength={120} aria-invalid={!!errors.name} />
            {errors.name && <div className="field-error">{errors.name}</div>}
          </div>
          <div className="field">
            <label htmlFor="ct-email">Email</label>
            <input id="ct-email" type="email" autoComplete="email" value={form.email} onChange={e => update('email', e.target.value)} aria-invalid={!!errors.email} />
            {errors.email && <div className="field-error">{errors.email}</div>}
          </div>
          <div className="field">
            <label htmlFor="ct-subject">Subject</label>
            <input id="ct-subject" value={form.subject} onChange={e => update('subject', e.target.value)} placeholder="Optional" maxLength={150} />
          </div>
          <div className="field">
            <label htmlFor="ct-message">Message</label>
            <textarea id="ct-message" rows="5" value={form.message} onChange={e => update('message', e.target.value)} maxLength={2000} aria-invalid={!!errors.message} />
            {errors.message && <div className="field-error">{errors.message}</div>}
          </div>
          <button className="btn btn-primary btn-block" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <FaWhatsapp aria-hidden="true" /> Send via WhatsApp
          </button>
          {blocked && (
            <div className="field-error" role="alert" style={{ marginTop: 12 }}>
              Your browser blocked the WhatsApp popup — please allow popups for this site, or{' '}
              <a href={`${BRAND_WHATSAPP}?text=${encodeURIComponent([`Name: ${form.name.trim()}`, `Email: ${form.email.trim()}`, form.subject.trim() ? `Subject: ${form.subject.trim()}` : null, '', form.message.trim()].filter(l => l !== null).join('\n'))}`} target="_blank" rel="noopener noreferrer">tap here to open it</a>.
            </div>
          )}
        </Reveal>
      </div>
    </>
  )
}