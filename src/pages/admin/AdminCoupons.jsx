import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { useUI } from '../../context/UIContext'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import { CloseIcon } from '../../components/Icons'
import { formatPrice } from '../../lib/currency'

const emptyCoupon = {
  code: '', type: 'percent', value: '', active: true,
  expires_at: '', min_subtotal: '', usage_limit: ''
}

export default function AdminCoupons() {
  const { showToast } = useUI()
  const [coupons, setCoupons] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [editCoupon, setEditCoupon] = useState(null)
  const [saving, setSaving] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState(null)
  const [busyCode, setBusyCode] = useState(null)
  const [referralEnabled, setReferralEnabled] = useState(true)
  const [referralUpdating, setReferralUpdating] = useState(false)
  // get_or_create_referral_code() (the SQL function behind "Refer a
  // Friend") always names its codes with this exact prefix — every
  // customer who ever generates one adds a row here, forever, mixed in
  // with the handful of promo codes actually managed on this page. Off
  // by default so the list an admin actually works with day-to-day
  // stays short and doesn't slowly fill up with one-off customer codes.
  const [showReferralCodes, setShowReferralCodes] = useState(false)

  const editModalRef = useFocusTrap(!!editCoupon)
  const deleteModalRef = useFocusTrap(!!deleteConfirm)

  async function load() {
    setLoading(true)
    setError(null)
    const { data, error: fetchError } = await supabase.from('coupons').select('*').order('created_at', { ascending: false })
    if (fetchError) setError(fetchError.message)
    else setCoupons(data || [])
    setLoading(false)
  }

  // Site-wide switch for the "Refer a Friend" feature — a separate
  // site_settings row, not a coupon itself, since it needs to also block
  // brand-new codes from being generated (see get_or_create_referral_code)
  // and existing codes from being redeemed, not just hide the page.
  async function loadReferralSetting() {
    const { data } = await supabase.from('site_settings').select('value').eq('key', 'referral_enabled').maybeSingle()
    setReferralEnabled(data ? data.value === 'true' : true)
  }

  async function toggleReferral() {
    setReferralUpdating(true)
    const next = !referralEnabled
    const { error: toggleError } = await supabase.from('site_settings').upsert({
      key: 'referral_enabled', value: String(next), updated_at: new Date().toISOString()
    })
    setReferralUpdating(false)
    if (toggleError) {
      showToast(`Couldn't update this: ${toggleError.message}`)
      return
    }
    setReferralEnabled(next)
  }

  useEffect(() => { load(); loadReferralSetting() }, [])

  useEffect(() => {
    if (!editCoupon && !deleteConfirm) return
    function onKeyDown(e) {
      if (e.key !== 'Escape') return
      if (deleteConfirm) setDeleteConfirm(null)
      else if (editCoupon && !saving) setEditCoupon(null)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [editCoupon, deleteConfirm, saving])

  function openNew() {
    setEditCoupon({ ...emptyCoupon, isNew: true })
  }

  function openEdit(c) {
    setEditCoupon({
      isNew: false,
      originalCode: c.code,
      code: c.code,
      type: c.type,
      value: String(c.value),
      active: c.active,
      expires_at: c.expires_at || '',
      min_subtotal: c.min_subtotal != null ? String(c.min_subtotal) : '',
      usage_limit: c.usage_limit != null ? String(c.usage_limit) : ''
    })
  }

  function validate(c) {
    if (!c.code.trim()) return 'Enter a coupon code.'
    if (!/^[A-Za-z0-9_-]{3,24}$/.test(c.code.trim())) return 'Code must be 3–24 letters, numbers, - or _ (no spaces).'
    const value = parseFloat(c.value)
    if (!value || value <= 0) return 'Enter a value greater than zero.'
    if (c.type === 'percent' && value > 100) return "A percentage discount can't exceed 100."
    if (c.min_subtotal && parseFloat(c.min_subtotal) < 0) return 'Minimum order amount can\'t be negative.'
    if (c.usage_limit && (!Number.isInteger(Number(c.usage_limit)) || Number(c.usage_limit) < 1)) return 'Usage limit must be a whole number of 1 or more.'
    return null
  }

  async function saveCoupon() {
    const validationError = validate(editCoupon)
    if (validationError) {
      showToast(validationError)
      return
    }
    setSaving(true)
    const code = editCoupon.code.trim().toUpperCase()
    const payload = {
      code,
      type: editCoupon.type,
      value: parseFloat(editCoupon.value),
      active: editCoupon.active,
      expires_at: editCoupon.expires_at || null,
      min_subtotal: editCoupon.min_subtotal ? parseFloat(editCoupon.min_subtotal) : null,
      usage_limit: editCoupon.usage_limit ? parseInt(editCoupon.usage_limit, 10) : null
    }

    let dbError
    if (editCoupon.isNew) {
      const { error: insertError } = await supabase.from('coupons').insert([{ ...payload, times_used: 0 }])
      dbError = insertError
    } else if (editCoupon.originalCode !== code) {
      // Code is the primary key — renaming means insert-then-delete so
      // `times_used` (and the row's history) carries over instead of
      // resetting to a fresh row under the new code. This is two
      // separate network calls, not one transaction: if the insert
      // succeeds but the delete fails, the old code is still live and
      // usable — silently doubling up the coupon under two codes — so
      // the delete's own error has to be checked and surfaced, not just
      // the insert's.
      const original = coupons.find(c => c.code === editCoupon.originalCode)
      const { error: insertError } = await supabase.from('coupons').insert([{ ...payload, times_used: original?.times_used || 0 }])
      if (insertError) {
        dbError = insertError
      } else {
        const { error: deleteError } = await supabase.from('coupons').delete().eq('code', editCoupon.originalCode)
        if (deleteError) {
          setSaving(false)
          showToast(`Renamed to "${code}", but couldn't remove the old code "${editCoupon.originalCode}" — it's still active. Delete it manually below.`)
          setEditCoupon(null)
          load()
          return
        }
      }
    } else {
      const { error: updateError } = await supabase.from('coupons').update(payload).eq('code', code)
      dbError = updateError
    }

    setSaving(false)
    if (dbError) {
      showToast(dbError.code === '23505' ? `Code "${code}" is already in use.` : `Couldn't save: ${dbError.message}`)
      return
    }
    showToast(editCoupon.isNew ? 'Coupon created' : 'Coupon updated')
    setEditCoupon(null)
    load()
  }

  async function toggleActive(c) {
    setBusyCode(c.code)
    const { error: updateError } = await supabase.from('coupons').update({ active: !c.active }).eq('code', c.code)
    setBusyCode(null)
    if (updateError) {
      showToast(`Couldn't update: ${updateError.message}`)
      return
    }
    setCoupons(prev => prev.map(x => x.code === c.code ? { ...x, active: !x.active } : x))
  }

  async function deleteCoupon() {
    if (!deleteConfirm) return
    const { error: deleteError } = await supabase.from('coupons').delete().eq('code', deleteConfirm.code)
    if (deleteError) {
      showToast(`Couldn't delete: ${deleteError.message}`)
      return
    }
    showToast('Coupon deleted')
    setCoupons(prev => prev.filter(c => c.code !== deleteConfirm.code))
    setDeleteConfirm(null)
  }

  function isReferralCode(c) {
    return c.code.startsWith('FRIEND')
  }

  function statusLabel(c) {
    if (!c.active) return { text: 'Inactive', cls: 'cancelled' }
    if (c.expires_at && new Date(c.expires_at) < new Date()) return { text: 'Expired', cls: 'cancelled' }
    if (c.usage_limit && c.times_used >= c.usage_limit) return { text: 'Used up', cls: 'cancelled' }
    return { text: 'Active', cls: 'delivered' }
  }

  return (
    <>
      <div className="admin-header-row">
        <h1>Coupons</h1>
        <button className="btn btn-primary" onClick={openNew}>+ New Coupon</button>
      </div>

      <div className="notice-banner" style={{ marginBottom: 28, alignItems: 'center' }}>
        <p>
          <b>Refer a Friend program:</b> {referralEnabled ? 'customers can generate and share referral codes.' : 'turned off — the "Refer a Friend" link is hidden, no new codes can be created, and existing codes are rejected at checkout.'}
        </p>
        <button className="btn-line" style={{ fontSize: 11.5, padding: '6px 14px', whiteSpace: 'nowrap' }} onClick={toggleReferral} disabled={referralUpdating}>
          {referralUpdating ? 'Saving…' : referralEnabled ? 'Turn Off' : 'Turn On'}
        </button>
      </div>

      {(() => {
        const referralCount = coupons.filter(isReferralCode).length
        const visibleCoupons = showReferralCodes ? coupons : coupons.filter(c => !isReferralCode(c))

        if (error) {
          return (
            <div className="notice-banner warning">
              <p>Couldn't load coupons: {error}</p>
              <button onClick={load}>Retry</button>
            </div>
          )
        }
        if (loading) return <p style={{ color: 'var(--muted)' }}>Loading…</p>
        if (coupons.length === 0) {
          return (
            <div className="empty-state">
              <h2>No coupons yet</h2>
              <p>Create a code to run a discount or promo campaign.</p>
              <button className="btn btn-primary" onClick={openNew}>+ New Coupon</button>
            </div>
          )
        }
        return (
          <>
            {referralCount > 0 && (
              <button
                className="btn-line"
                style={{ fontSize: 11, marginBottom: 16 }}
                onClick={() => setShowReferralCodes(s => !s)}
              >
                {showReferralCodes ? 'Hide' : 'Show'} {referralCount} customer referral code{referralCount === 1 ? '' : 's'}
              </button>
            )}
            {visibleCoupons.length === 0 ? (
              <p style={{ color: 'var(--muted)' }}>No promo coupons yet — only customer referral codes exist so far.</p>
            ) : (
        <div className="admin-table-scroll">
          <table className="admin-table">
            <thead>
              <tr><th>Code</th><th>Discount</th><th>Status</th><th>Used</th><th>Expires</th><th></th></tr>
            </thead>
            <tbody>
              {visibleCoupons.map(c => {
                const status = statusLabel(c)
                return (
                  <tr key={c.code}>
                    <td className="mono">
                      {c.code}
                      {isReferralCode(c) && <span className="admin-badge" style={{ marginLeft: 8 }}>Referral</span>}
                    </td>
                    <td>{c.type === 'percent' ? `${c.value}%` : formatPrice(c.value)}{c.min_subtotal ? ` (min ${formatPrice(c.min_subtotal)})` : ''}</td>
                    <td><span className={`stats-status-pill ${status.cls}`}>{status.text}</span></td>
                    <td>{c.times_used}{c.usage_limit ? ` / ${c.usage_limit}` : ''}</td>
                    <td>{c.expires_at ? new Date(c.expires_at).toLocaleDateString('en-GB') : '—'}</td>
                    <td>
                      <div className="admin-actions">
                        <button onClick={() => toggleActive(c)} disabled={busyCode === c.code}>{c.active ? 'Deactivate' : 'Activate'}</button>
                        <button onClick={() => openEdit(c)}>Edit</button>
                        <button className="danger" onClick={() => setDeleteConfirm(c)}>Delete</button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
            )}
          </>
        )
      })()}

      {/* Add/edit modal */}
      <div className={`modal-scrim ${editCoupon ? 'open' : ''}`} onClick={() => !saving && setEditCoupon(null)} inert={editCoupon ? undefined : ''}>
        {editCoupon && (
          <div className="modal-panel stats-expense-modal" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={editCoupon.isNew ? 'New coupon' : 'Edit coupon'} ref={editModalRef}>
            <button className="modal-close" onClick={() => setEditCoupon(null)} aria-label="Close"><CloseIcon /></button>
            <h2 style={{ fontFamily: 'var(--display)', fontSize: 22, fontWeight: 500, marginBottom: 20 }}>
              {editCoupon.isNew ? 'New Coupon' : 'Edit Coupon'}
            </h2>

            <div className="field">
              <label htmlFor="cp-code">Code *</label>
              <input id="cp-code" value={editCoupon.code} maxLength={24}
                onChange={e => setEditCoupon(prev => ({ ...prev, code: e.target.value.toUpperCase() }))}
                placeholder="OATH10" />
            </div>
            <div className="field-grid-2">
              <div className="field">
                <label htmlFor="cp-type">Discount Type</label>
                <select id="cp-type" value={editCoupon.type} onChange={e => setEditCoupon(prev => ({ ...prev, type: e.target.value }))}>
                  <option value="percent">Percentage (%)</option>
                  <option value="fixed">Fixed Amount (EGP)</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="cp-value">Value *</label>
                <input id="cp-value" type="number" min="0" step="0.01" value={editCoupon.value}
                  onChange={e => setEditCoupon(prev => ({ ...prev, value: e.target.value }))}
                  placeholder={editCoupon.type === 'percent' ? '10' : '50'} />
              </div>
            </div>
            <div className="field-grid-2">
              <div className="field">
                <label htmlFor="cp-min">Minimum Order (optional)</label>
                <input id="cp-min" type="number" min="0" step="0.01" value={editCoupon.min_subtotal}
                  onChange={e => setEditCoupon(prev => ({ ...prev, min_subtotal: e.target.value }))} placeholder="No minimum" />
              </div>
              <div className="field">
                <label htmlFor="cp-limit">Usage Limit (optional)</label>
                <input id="cp-limit" type="number" min="1" step="1" value={editCoupon.usage_limit}
                  onChange={e => setEditCoupon(prev => ({ ...prev, usage_limit: e.target.value }))} placeholder="Unlimited" />
              </div>
            </div>
            <div className="field">
              <label htmlFor="cp-expires">Expires On (optional)</label>
              <input id="cp-expires" type="date" value={editCoupon.expires_at}
                onChange={e => setEditCoupon(prev => ({ ...prev, expires_at: e.target.value }))} />
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, marginBottom: 20 }}>
              <input type="checkbox" checked={editCoupon.active}
                onChange={e => setEditCoupon(prev => ({ ...prev, active: e.target.checked }))} />
              Active
            </label>

            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
              <button className="btn btn-outline" disabled={saving} onClick={() => setEditCoupon(null)}>Cancel</button>
              <button className="btn btn-primary" disabled={saving} onClick={saveCoupon}>
                {saving ? 'Saving…' : 'Save Coupon'}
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
            <h2 style={{ fontFamily: 'var(--display)', fontSize: 20, fontWeight: 500, color: 'var(--danger)', marginBottom: 12 }}>Delete this coupon?</h2>
            <p style={{ color: 'var(--muted)', fontSize: 14, marginBottom: 24 }}>
              Code <strong className="mono">{deleteConfirm.code}</strong> will stop working immediately. This can't be undone.
            </p>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
              <button className="btn btn-outline" onClick={() => setDeleteConfirm(null)}>Cancel</button>
              <button className="btn btn-primary" style={{ background: 'var(--danger)' }} onClick={deleteCoupon}>Delete</button>
            </div>
          </div>
        )}
      </div>
    </>
  )
}