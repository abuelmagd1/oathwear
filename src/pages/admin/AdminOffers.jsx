import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { useUI } from '../../context/UIContext'
import { useSiteSettings } from '../../context/SiteSettingsContext'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import { CloseIcon } from '../../components/Icons'
import { isOfferLive } from '../../lib/offers'

// Offers live in the same key/value site_settings table the announcement
// banner and site photos already use (one row, key='offers', value = this
// array as a JSON string) rather than a new database table — every field
// below is admin-authored marketing copy, not something that needs its
// own relational schema, RLS policy, or migration to add.
const SETTINGS_KEY = 'offers'

const ACCENTS = [
  { name: 'Ink', value: '#12233d' },
  { name: 'Ganzari', value: '#4f6f52' },
  { name: 'Rust', value: '#a3542c' },
  { name: 'Plum', value: '#5b3a5c' },
  { name: 'Slate', value: '#3d4a52' }
]

const emptyOffer = () => ({
  id: `off_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
  active: true,
  headline: '',
  subtext: '',
  badge: '',
  minPieces: '',
  freeShipping: false,
  discountType: 'none',
  discountValue: '',
  couponCode: '',
  ctaText: 'Shop Now',
  ctaLink: '/shop',
  accent: ACCENTS[0].value,
  startsAt: '',
  endsAt: ''
})

function statusOf(o) {
  if (!o.active) return { text: 'Inactive', cls: 'cancelled' }
  const now = new Date()
  if (o.startsAt && new Date(o.startsAt) > now) return { text: 'Scheduled', cls: 'processing' }
  if (o.endsAt && new Date(o.endsAt) < now) return { text: 'Ended', cls: 'cancelled' }
  return isOfferLive(o) ? { text: 'Live', cls: 'delivered' } : { text: 'Inactive', cls: 'cancelled' }
}

// Turns the structured perk fields (free shipping / min pieces / a
// discount) into the same short chips the storefront shows, so the admin
// sees exactly what customers will see while editing — not just raw
// field values.
function perkChips(o) {
  const chips = []
  if (o.freeShipping) chips.push('Free Shipping')
  if (o.minPieces) chips.push(`Min. ${o.minPieces} piece${Number(o.minPieces) === 1 ? '' : 's'}`)
  if (o.discountType === 'percent' && o.discountValue) chips.push(`${o.discountValue}% Off`)
  if (o.discountType === 'amount' && o.discountValue) chips.push(`${o.discountValue} EGP Off`)
  if (o.couponCode) chips.push(`Code: ${o.couponCode}`)
  return chips
}

export default function AdminOffers() {
  const { showToast } = useUI()
  const { settings, refresh } = useSiteSettings()
  const [offers, setOffers] = useState(null)
  const [editOffer, setEditOffer] = useState(null)
  const [saving, setSaving] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState(null)
  const [error, setError] = useState('')
  const [couponCodes, setCouponCodes] = useState([])

  const editModalRef = useFocusTrap(!!editOffer)
  const deleteModalRef = useFocusTrap(!!deleteConfirm)

  // settings.offers only exists once useSiteSettings has loaded — this
  // keeps local editable state in sync with it, but only from the raw
  // settings value, never fighting with unsaved local edits.
  useEffect(() => {
    const raw = settings[SETTINGS_KEY]
    if (!raw) { setOffers([]); return }
    try {
      const parsed = JSON.parse(raw)
      setOffers(Array.isArray(parsed) ? parsed : [])
    } catch {
      setOffers([])
    }
  }, [settings])

  // Existing coupon codes, so the admin can tie an offer to a real,
  // functioning discount instead of just typing a code that doesn't
  // actually work at checkout — shown as suggestions, not a hard
  // requirement, since plenty of offers (free shipping, a bundle
  // callout) don't need a code at all.
  useEffect(() => {
    supabase.from('coupons').select('code, active').eq('active', true).then(({ data }) => {
      if (data) setCouponCodes(data.map(c => c.code))
    })
  }, [])

  async function persist(next) {
    setSaving(true)
    setError('')
    const { error: dbError } = await supabase.from('site_settings').upsert({
      key: SETTINGS_KEY, value: JSON.stringify(next), updated_at: new Date().toISOString()
    })
    setSaving(false)
    if (dbError) {
      setError(`Couldn't save: ${dbError.message}`)
      showToast("Couldn't save offers")
      return false
    }
    await refresh()
    return true
  }

  function openNew() {
    setEditOffer(emptyOffer())
  }

  function openEdit(o) {
    setEditOffer({ ...o })
  }

  function validate(o) {
    if (!o.headline.trim()) return 'Give the offer a headline.'
    if (o.minPieces && (!Number.isInteger(Number(o.minPieces)) || Number(o.minPieces) < 1)) return 'Minimum pieces must be a whole number of 1 or more.'
    if (o.discountType !== 'none') {
      const v = parseFloat(o.discountValue)
      if (!v || v <= 0) return 'Enter a discount value greater than zero.'
      if (o.discountType === 'percent' && v > 100) return "A percentage discount can't exceed 100."
    }
    if (o.startsAt && o.endsAt && new Date(o.endsAt) < new Date(o.startsAt)) return 'End date is before the start date.'
    return null
  }

  async function saveOffer() {
    const validationError = validate(editOffer)
    if (validationError) { showToast(validationError); return }
    const clean = {
      ...editOffer,
      headline: editOffer.headline.trim(),
      subtext: editOffer.subtext.trim(),
      badge: editOffer.badge.trim(),
      couponCode: editOffer.couponCode.trim().toUpperCase(),
      ctaText: editOffer.ctaText.trim() || 'Shop Now',
      ctaLink: editOffer.ctaLink.trim() || '/shop',
      minPieces: editOffer.minPieces ? parseInt(editOffer.minPieces, 10) : null,
      discountValue: editOffer.discountType !== 'none' ? parseFloat(editOffer.discountValue) : null
    }
    const exists = offers.some(o => o.id === clean.id)
    const next = exists ? offers.map(o => o.id === clean.id ? clean : o) : [...offers, clean]
    if (await persist(next)) {
      showToast(exists ? 'Offer updated' : 'Offer created')
      setEditOffer(null)
    }
  }

  async function toggleActive(o) {
    await persist(offers.map(x => x.id === o.id ? { ...x, active: !x.active } : x))
  }

  async function move(o, dir) {
    const i = offers.findIndex(x => x.id === o.id)
    const j = i + dir
    if (j < 0 || j >= offers.length) return
    const next = [...offers]
    ;[next[i], next[j]] = [next[j], next[i]]
    await persist(next)
  }

  async function deleteOffer() {
    if (!deleteConfirm) return
    if (await persist(offers.filter(o => o.id !== deleteConfirm.id))) {
      showToast('Offer deleted')
      setDeleteConfirm(null)
    }
  }

  if (offers === null) return <p style={{ color: 'var(--muted)' }}>Loading…</p>

  return (
    <>
      <div className="admin-header-row">
        <h1>Offers</h1>
        <button className="btn btn-primary" onClick={openNew}>+ New Offer</button>
      </div>
      <p style={{ color: 'var(--muted)', fontSize: 13.5, maxWidth: 620, marginBottom: 28 }}>
        Build any promotion you can think of — a bundle deal, a free-shipping push, a percentage
        off, or just an announcement — and it shows up as a banner near the top of the home page.
        Mix and match: free shipping, a minimum piece count, and a discount can all be part of the
        same offer, or none of them if you just want a message.
      </p>

      {error && <div className="notice-banner error" style={{ marginBottom: 20 }}><p>{error}</p></div>}

      {offers.length === 0 ? (
        <div className="empty-state">
          <h2>No offers yet</h2>
          <p>Create one to feature it on the home page.</p>
          <button className="btn btn-primary" onClick={openNew}>+ New Offer</button>
        </div>
      ) : (
        <div className="admin-offer-list">
          {offers.map((o, i) => {
            const status = statusOf(o)
            const chips = perkChips(o)
            return (
              <div className="admin-offer-card" key={o.id} style={{ '--offer-accent': o.accent || ACCENTS[0].value }}>
                <div className="admin-offer-card-head">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    {o.badge && <span className="admin-offer-badge">{o.badge}</span>}
                    <b style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.headline}</b>
                  </div>
                  <span className={`stats-status-pill ${status.cls}`}>{status.text}</span>
                </div>
                {o.subtext && <p className="admin-offer-subtext">{o.subtext}</p>}
                {chips.length > 0 && (
                  <div className="admin-offer-chips">
                    {chips.map(c => <span key={c}>{c}</span>)}
                  </div>
                )}
                <div className="admin-actions" style={{ marginTop: 14 }}>
                  <button onClick={() => move(o, -1)} disabled={saving || i === 0} aria-label="Move up">↑</button>
                  <button onClick={() => move(o, 1)} disabled={saving || i === offers.length - 1} aria-label="Move down">↓</button>
                  <button onClick={() => toggleActive(o)} disabled={saving}>{o.active ? 'Deactivate' : 'Activate'}</button>
                  <button onClick={() => openEdit(o)}>Edit</button>
                  <button className="danger" onClick={() => setDeleteConfirm(o)}>Delete</button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Add/edit modal */}
      <div className={`modal-scrim ${editOffer ? 'open' : ''}`} onClick={() => !saving && setEditOffer(null)} inert={editOffer ? undefined : ''}>
        {editOffer && (
          <div className="modal-panel stats-expense-modal" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={offers.some(o => o.id === editOffer.id) ? 'Edit offer' : 'New offer'} ref={editModalRef}>
            <button className="modal-close" onClick={() => setEditOffer(null)} aria-label="Close"><CloseIcon /></button>
            <h2 style={{ fontFamily: 'var(--display)', fontSize: 22, fontWeight: 500, marginBottom: 20 }}>
              {offers.some(o => o.id === editOffer.id) ? 'Edit Offer' : 'New Offer'}
            </h2>

            <div className="field">
              <label htmlFor="of-headline">Headline *</label>
              <input id="of-headline" value={editOffer.headline} maxLength={80}
                onChange={e => setEditOffer(prev => ({ ...prev, headline: e.target.value }))}
                placeholder="Buy 2 Sets, Ship Free" />
            </div>
            <div className="field">
              <label htmlFor="of-subtext">Subtext (optional)</label>
              <input id="of-subtext" value={editOffer.subtext} maxLength={140}
                onChange={e => setEditOffer(prev => ({ ...prev, subtext: e.target.value }))}
                placeholder="Stock up on scrubs and skip the delivery fee." />
            </div>
            <div className="field-grid-2">
              <div className="field">
                <label htmlFor="of-badge">Badge Label (optional)</label>
                <input id="of-badge" value={editOffer.badge} maxLength={20}
                  onChange={e => setEditOffer(prev => ({ ...prev, badge: e.target.value }))}
                  placeholder="LIMITED TIME" />
              </div>
              <div className="field">
                <label htmlFor="of-pieces">Minimum Pieces (optional)</label>
                <input id="of-pieces" type="number" min="1" step="1" value={editOffer.minPieces}
                  onChange={e => setEditOffer(prev => ({ ...prev, minPieces: e.target.value }))}
                  placeholder="e.g. 2" />
              </div>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, margin: '4px 0 6px' }}>
              <input type="checkbox" checked={editOffer.freeShipping}
                onChange={e => setEditOffer(prev => ({ ...prev, freeShipping: e.target.checked }))} />
              This offer includes free shipping
            </label>
            <p style={{ color: 'var(--muted)', fontSize: 11.5, margin: '0 0 18px' }}>
              This actually waives the delivery fee at checkout — not just a label — for any order
              that meets the minimum pieces above (or every order, if left blank) while this offer
              is Live. It's checked against the same Active/Scheduled/Ended status shown on this
              page, so turning the offer off or letting it expire stops the discount immediately.
            </p>

            <div className="field-grid-2">
              <div className="field">
                <label htmlFor="of-disc-type">Discount</label>
                <select id="of-disc-type" value={editOffer.discountType}
                  onChange={e => setEditOffer(prev => ({ ...prev, discountType: e.target.value }))}>
                  <option value="none">No discount — message only</option>
                  <option value="percent">Percentage (%)</option>
                  <option value="amount">Fixed Amount (EGP)</option>
                </select>
              </div>
              {editOffer.discountType !== 'none' && (
                <div className="field">
                  <label htmlFor="of-disc-value">Value *</label>
                  <input id="of-disc-value" type="number" min="0" step="0.01" value={editOffer.discountValue}
                    onChange={e => setEditOffer(prev => ({ ...prev, discountValue: e.target.value }))}
                    placeholder={editOffer.discountType === 'percent' ? '15' : '50'} />
                </div>
              )}
            </div>
            {editOffer.discountType !== 'none' && (
              <p style={{ color: 'var(--muted)', fontSize: 11.5, margin: '-10px 0 18px' }}>
                ⚠️ Just a label on the banner, same as the coupon code below — it doesn't reduce the
                price on its own. For customers to actually get {editOffer.discountType === 'percent' ? `${editOffer.discountValue || '__'}%` : `${editOffer.discountValue || '__'} EGP`} off,
                set up a matching coupon on the <strong>Coupons</strong> page and put its code below.
              </p>
            )}

            <div className="field">
              <label htmlFor="of-code">Coupon Code (optional)</label>
              <input id="of-code" value={editOffer.couponCode} maxLength={24} list="of-coupon-codes"
                onChange={e => setEditOffer(prev => ({ ...prev, couponCode: e.target.value.toUpperCase() }))}
                placeholder="Leave blank for no code" />
              <datalist id="of-coupon-codes">
                {couponCodes.map(c => <option key={c} value={c} />)}
              </datalist>
              <p style={{ color: 'var(--muted)', fontSize: 11.5, marginTop: 6 }}>
                Only shown as a label on the banner — doesn't create the discount itself. Set up
                the matching code on the <strong>Coupons</strong> page so it actually works at checkout.
              </p>
            </div>

            <div className="field-grid-2">
              <div className="field">
                <label htmlFor="of-cta-text">Button Text</label>
                <input id="of-cta-text" value={editOffer.ctaText} maxLength={24}
                  onChange={e => setEditOffer(prev => ({ ...prev, ctaText: e.target.value }))} />
              </div>
              <div className="field">
                <label htmlFor="of-cta-link">Button Link</label>
                <input id="of-cta-link" value={editOffer.ctaLink} maxLength={200}
                  onChange={e => setEditOffer(prev => ({ ...prev, ctaLink: e.target.value }))}
                  placeholder="/shop" />
              </div>
            </div>

            <div className="field">
              <label>Accent Color</label>
              <div className="admin-offer-swatches">
                {ACCENTS.map(a => (
                  <button
                    type="button"
                    key={a.value}
                    className={`admin-offer-swatch ${editOffer.accent === a.value ? 'active' : ''}`}
                    style={{ background: a.value }}
                    title={a.name}
                    aria-label={a.name}
                    onClick={() => setEditOffer(prev => ({ ...prev, accent: a.value }))}
                  />
                ))}
              </div>
            </div>

            <div className="field-grid-2">
              <div className="field">
                <label htmlFor="of-starts">Starts On (optional)</label>
                <input id="of-starts" type="date" value={editOffer.startsAt}
                  onChange={e => setEditOffer(prev => ({ ...prev, startsAt: e.target.value }))} />
              </div>
              <div className="field">
                <label htmlFor="of-ends">Ends On (optional)</label>
                <input id="of-ends" type="date" value={editOffer.endsAt}
                  onChange={e => setEditOffer(prev => ({ ...prev, endsAt: e.target.value }))} />
              </div>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, marginBottom: 20 }}>
              <input type="checkbox" checked={editOffer.active}
                onChange={e => setEditOffer(prev => ({ ...prev, active: e.target.checked }))} />
              Active
            </label>

            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
              <button className="btn btn-outline" disabled={saving} onClick={() => setEditOffer(null)}>Cancel</button>
              <button className="btn btn-primary" disabled={saving} onClick={saveOffer}>
                {saving ? 'Saving…' : 'Save Offer'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Delete confirmation */}
      <div className={`modal-scrim ${deleteConfirm ? 'open' : ''}`} onClick={() => setDeleteConfirm(null)} inert={deleteConfirm ? undefined : ''}>
        {deleteConfirm && (
          <div className="modal-panel stats-expense-modal" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Confirm delete" ref={deleteModalRef}>
            <button className="modal-close" onClick={() => setDeleteConfirm(null)} aria-label="Close"><CloseIcon /></button>
            <h2 style={{ fontFamily: 'var(--display)', fontSize: 20, fontWeight: 500, color: 'var(--danger)', marginBottom: 12 }}>Delete this offer?</h2>
            <p style={{ color: 'var(--muted)', fontSize: 14, marginBottom: 24 }}>
              <strong>{deleteConfirm.headline}</strong> will come off the home page immediately. This can't be undone.
            </p>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
              <button className="btn btn-outline" onClick={() => setDeleteConfirm(null)}>Cancel</button>
              <button className="btn btn-primary" style={{ background: 'var(--danger)' }} onClick={deleteOffer}>Delete</button>
            </div>
          </div>
        )}
      </div>
    </>
  )
}