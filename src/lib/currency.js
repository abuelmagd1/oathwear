// The site's one currency formatter — every price on the site should be
// rendered through this, not built by hand with a literal "$" or "EGP", so
// changing currency or formatting later only ever needs to happen here.
export function formatPrice(amount) {
  const n = Number(amount) || 0
  return `${n.toFixed(2)} EGP`
}
