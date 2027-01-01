import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { useUI } from '../../context/UIContext'
import { useSiteSettings } from '../../context/SiteSettingsContext'
import { GOVERNORATES } from '../../data/governorates'

// Same site_settings key/value row pattern as offers and site content ?
// one row, key='shipping_rates', value = {default, rates: {governorate:
// price}} as JSON. Checkout.jsx reads this same key to price shipping
// for whichever governorate the customer picks.
const SETTINGS_KEY = 'shipping_rates'
const DEFAULT_RATE = 60

export default function AdminShipping() {
  const { showToast } = useUI()
  const { settings, refresh } = useSiteSettings()
  const [rates, setRates] = useState(null)
  const [defaultRate, setDefaultRate] = useState(DEFAULT_RATE)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const raw = settings[SETTINGS_KEY]
    if (!raw) {
      setRates(Object.fromEntries(GOVERNORATES.map(g => [g, DEFAULT_RATE])))
      setDefaultRate(DEFAULT_RATE)
      return
    }
    try {
      const parsed = JSON.parse(raw)
      const base = parsed.default ?? DEFAULT_RATE
      setRates(Object.fromEntries(GOVERNORATES.map(g => [g, parsed.rates?.[g] ?? base])))
      setDefaultRate(base)
    } catch {
      setRates(Object.fromEntries(GOVERNORATES.map(g => [g, DEFAULT_RATE])))
    }
  }, [settings])

  function updateRate(gov, value) {
    setRates(prev => ({ ...prev, [gov]: value }))
  }

  function applyDefaultToAll() {
    const v = parseFloat(defaultRate) || 0
    setRates(Object.fromEntries(GOVERNORATES.map(g => [g, v])))
  }

  async function save() {
    setSaving(true)
    const clean = {}
    for (const g of GOVERNORATES) {
      const v = parseFloat(rates[g])
      clean[g] = Number.isFinite(v) && v >= 0 ? v : 0
    }
    const payload = { default: parseFloat(defaultRate) || 0, rates: clean }
    const { error } = await supabase.from('site_settings').upsert({
      key: SETTINGS_KEY, value: JSON.stringify(payload), updated_at: new Date().toISOString()
    })
    setSaving(false)
    if (error) { showToast(`Couldn't save: ${error.message}`); return }
    await refresh()
    showToast('Shipping rates saved')
  }

  if (rates === null) return <p style={{ color: 'var(--muted)' }}>Loading…</p>

  return (
    <>
      <div className="admin-header-row">
        <h1>Shipping Rates</h1>
        <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save All'}</button>
      </div>
      <p style={{ color: 'var(--muted)', fontSize: 13.5, maxWidth: 640, marginBottom: 26 }}>
        Set a delivery price for each governorate. At checkout, the customer picks their governorate
        and this price is added to their order total automatically (set a governorate to 0 if delivery
        there is always free). This is the base rate — an active <strong>Offer</strong> with "free
        shipping" turned on overrides it to 0 for any order that qualifies, on top of whatever's set
        here.
      </p>

      <div className="admin-shipping-default">
        <div className="field" style={{ maxWidth: 200, marginBottom: 0 }}>
          <label htmlFor="ship-default">Quick-fill rate (EGP)</label>
          <input id="ship-default" type="number" min="0" step="1" value={defaultRate} onChange={e => setDefaultRate(e.target.value)} />
        </div>
        <button type="button" className="btn-line" onClick={applyDefaultToAll}>Apply to all governorates</button>
      </div>

      <div className="admin-shipping-grid">
        {GOVERNORATES.map(g => (
          <div className="admin-shipping-row" key={g}>
            <span>{g}</span>
            <div className="admin-shipping-input">
              <input type="number" min="0" step="1" value={rates[g]} onChange={e => updateRate(g, e.target.value)} />
              <small>EGP</small>
            </div>
          </div>
        ))}
      </div>
    </>
  )
}