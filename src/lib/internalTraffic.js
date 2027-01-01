// Marks a browser as "internal" (the store owner / admin) so its visits,
// clicks and test orders are left out of ad reporting and funnel numbers.
// Shared by the Meta Pixel wrapper (pixel.js) and the funnel logger (funnel.js).
//
// Manual override on any device: open the site with ?pixel=off (stop tracking
// this browser) or ?pixel=on (resume; sign out of admin first, because an
// admin session re-flags the device automatically).
const INTERNAL_FLAG = 'ow_internal_traffic'

export function setInternalTraffic(on) {
  try {
    if (on) localStorage.setItem(INTERNAL_FLAG, '1')
    else localStorage.removeItem(INTERNAL_FLAG)
  } catch { /* storage unavailable */ }
}

export function isInternalTraffic() {
  try { return localStorage.getItem(INTERNAL_FLAG) === '1' } catch { return false }
}

if (typeof window !== 'undefined') {
  try {
    const flag = new URLSearchParams(window.location.search).get('pixel')
    if (flag === 'off') setInternalTraffic(true)
    if (flag === 'on') setInternalTraffic(false)
  } catch { /* ignore */ }
}
