import { Link, useNavigate } from 'react-router-dom'
import { useUI } from '../context/UIContext'
import { useAuth } from '../context/AuthContext'
import { useWishlist } from '../context/WishlistContext'
import { useSiteSettings } from '../context/SiteSettingsContext'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { SunIcon, MoonIcon } from './Icons'

// Split out of Header.jsx so this panel is a sibling of the other overlay
// panels (SearchOverlay, CartDrawer) at the layout root instead of a child
// of the fixed header — see StorefrontLayout.jsx for why that nesting was
// breaking taps on every link in here.
//
// The four top-level nav categories (matching the reference design's
// simple top-dropdown) stay the main content. Account, Wishlist, Admin,
// Refer a Friend, and the theme toggle are added below them: all of
// those are hidden from the header itself below 920px (see Header.jsx's
// .hide-on-mobile), so on a phone/tablet this menu is the *only* way to
// reach them — leaving any of them out (as an earlier version of this
// file did for Admin/Refer a Friend) meant there was simply no way to
// open the admin panel, or refer a friend, from a phone or tablet at all,
// even fully signed in as an admin.
export default function MobileMenu() {
  const { mobileMenuOpen, setMobileMenuOpen, theme, toggleTheme } = useUI()
  const { user, isAdmin, signOut } = useAuth()
  const { ids } = useWishlist()
  const { settings } = useSiteSettings()
  const referralEnabled = settings.referral_enabled !== 'false'
  const navigate = useNavigate()
  const mobileMenuRef = useFocusTrap(mobileMenuOpen)

  function close() { setMobileMenuOpen(false) }

  async function handleSignOut() {
    close()
    await signOut()
    navigate('/')
  }

  return (
    <div className={`mobile-menu ${mobileMenuOpen ? 'open' : ''}`} role="dialog" aria-modal="true" aria-label="Menu" ref={mobileMenuRef} inert={mobileMenuOpen ? undefined : ''}>
      <nav className="mobile-links">
        <Link to="/shop" onClick={close}>Shop</Link>
        <Link to="/shop?category=men" onClick={close}>Men</Link>
        <Link to="/shop?category=women" onClick={close}>Women</Link>
        <Link to="/about" onClick={close}>About</Link>
        <Link to="/reviews" onClick={close}>Reviews</Link>
      </nav>
      <div className="mobile-menu-utility">
        <Link to="/wishlist" onClick={close}>Wishlist{ids.length ? ` (${ids.length})` : ''}</Link>
        {user && isAdmin && <Link to="/admin" onClick={close}>Admin</Link>}
        {user && <Link to="/my-orders" onClick={close}>My Orders</Link>}
        {user && referralEnabled && <Link to="/refer" onClick={close}>Refer a Friend</Link>}
        {user ? (
          <button onClick={handleSignOut}>Sign Out</button>
        ) : (
          <Link to="/login" onClick={close}>Account</Link>
        )}
        <button onClick={toggleTheme}>
          {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
        </button>
      </div>
    </div>
  )
}