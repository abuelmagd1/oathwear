// Single source of truth for "is this offer actually live right now" —
// used by both AdminOffers (to show the Live/Scheduled/Ended badge) and
// Checkout (to decide whether its free-shipping perk should actually
// apply). Keeping this in one place means the storefront can never
// waive a fee for an offer the admin's own list would call "Ended".
export function isOfferLive(offer) {
  if (!offer || !offer.active) return false
  const now = new Date()
  if (offer.startsAt && new Date(offer.startsAt) > now) return false
  if (offer.endsAt && new Date(offer.endsAt) < now) return false
  return true
}

// The first live offer that grants free shipping and whose minimum
// piece count (if any) the cart actually meets — or null if none
// qualifies. Only ever reads `offers`; never invents a perk that isn't
// explicitly configured on the Offers page.
export function activeFreeShippingOffer(offers, totalQty) {
  if (!Array.isArray(offers)) return null
  return offers.find(o => isOfferLive(o) && o.freeShipping && (!o.minPieces || totalQty >= Number(o.minPieces))) || null
}
