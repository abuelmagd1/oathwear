import { Link } from 'react-router-dom'
import { useSiteSettings } from '../context/SiteSettingsContext'
import Reveal from './Reveal'

// Mirrors AdminOffers.jsx's own live/expired logic so an offer disappears
// from the home page the moment its end date passes, without needing the
// admin to remember to come back and deactivate it manually.
function isLive(o) {
  if (!o.active) return false
  const now = new Date()
  if (o.startsAt && new Date(o.startsAt) > now) return false
  if (o.endsAt && new Date(o.endsAt) < now) return false
  return true
}

// Turns the structured perk fields into the short chips shown on the
// banner — kept identical to AdminOffers.jsx's version so what the admin
// previews while editing is exactly what customers see here.
function perkChips(o) {
  const chips = []
  if (o.freeShipping) chips.push('Free Shipping')
  if (o.minPieces) chips.push(`Min. ${o.minPieces} piece${Number(o.minPieces) === 1 ? '' : 's'}`)
  if (o.discountType === 'percent' && o.discountValue) chips.push(`${o.discountValue}% Off`)
  if (o.discountType === 'amount' && o.discountValue) chips.push(`${o.discountValue} EGP Off`)
  if (o.couponCode) chips.push(`Code: ${o.couponCode}`)
  return chips
}

export default function HomeOffers() {
  const { getJSON } = useSiteSettings()
  const offers = (getJSON('offers', []) || []).filter(isLive)

  if (offers.length === 0) return null

  return (
    <section className={`offers-band ${offers.length === 1 ? 'single' : ''}`}>
      <div className="wrap">
        <div className="offers-grid">
          {offers.map((o, i) => (
            <Reveal as="div" variant="scale" key={o.id} delay={i * 0.06} className="offer-banner" style={{ '--offer-accent': o.accent }}>
              {o.badge && <span className="offer-badge">{o.badge}</span>}
              <h3>{o.headline}</h3>
              {o.subtext && <p>{o.subtext}</p>}
              {perkChips(o).length > 0 && (
                <div className="offer-chips">
                  {perkChips(o).map(c => <span key={c}>{c}</span>)}
                </div>
              )}
              <Link to={o.ctaLink || '/shop'} className="btn offer-cta">{o.ctaText || 'Shop Now'}</Link>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}
