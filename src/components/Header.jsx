import { useEffect, useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useUI } from '../context/UIContext'
import { useCart } from '../context/CartContext'
import { useWishlist } from '../context/WishlistContext'
import { useAuth } from '../context/AuthContext'
import { useSiteSettings } from '../context/SiteSettingsContext'
import { SearchIcon, HeartIcon, BagIcon, MenuIcon, AccountIcon, SunIcon, MoonIcon, CloseIcon } from './Icons'

export default function Header() {
  const [scrolled, setScrolled] = useState(false)
  const { setCartOpen, setSearchOpen, mobileMenuOpen, setMobileMenuOpen, closeAll, theme, toggleTheme } = useUI()
  const { totalQty } = useCart()
  const { ids } = useWishlist()
  const { user, isAdmin, signOut } = useAuth()
  const { settings } = useSiteSettings()
  const referralEnabled = settings.referral_enabled !== 'false'
  const navigate = useNavigate()

  const logoSrc = theme === 'dark' ? '/logo-mark.png' : '/logo-mark-dark.png'

  async function handleSignOut() {
    await signOut()
    navigate('/')
  }

  const firstName = user?.user_metadata?.full_name?.split(' ')[0] || user?.email

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40)
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header className={`site-header ${scrolled ? 'scrolled' : ''}`}>
      <div className="wrap nav-inner">
        <Link to="/" className="brand" aria-label="OATHWEAR home" onClick={closeAll}>
          <img src={logoSrc} alt="OATHWEAR" />
        </Link>

        <ul className="main-links">
          <li><Link to="/shop" className="nav-trigger">Shop</Link></li>
          <li><NavLink to="/shop?category=men">Men</NavLink></li>
          <li><NavLink to="/shop?category=women">Women</NavLink></li>
          <li><NavLink to="/about">About</NavLink></li>
          <li><NavLink to="/reviews">Reviews</NavLink></li>
        </ul>

        <div className="nav-actions">
          <button
            className="icon-btn hide-on-mobile"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>
          <button className="icon-btn" onClick={() => setSearchOpen(true)} aria-label="Search"><SearchIcon /></button>
          <Link className="icon-btn hide-on-mobile" to="/wishlist" aria-label={`Wishlist${ids.length ? `, ${ids.length} items` : ''}`}>
            <HeartIcon />
            {ids.length > 0 && <span className="badge-count">{ids.length}</span>}
          </Link>
          <button className="icon-btn" onClick={() => setCartOpen(true)} aria-label={`Cart${totalQty ? `, ${totalQty} items` : ''}`}>
            <BagIcon />
            {totalQty > 0 && <span className="badge-count">{totalQty}</span>}
          </button>
          {user ? (
            <div className="auth-user-chip hide-on-mobile">
              {isAdmin && <Link to="/admin" style={{ textDecoration: 'underline', textUnderlineOffset: 3 }}>Admin</Link>}
              <Link to="/my-orders" style={{ textDecoration: 'underline', textUnderlineOffset: 3 }}>My Orders</Link>
              {referralEnabled && <Link to="/refer" style={{ textDecoration: 'underline', textUnderlineOffset: 3 }}>Refer a Friend</Link>}
              <span>{firstName}</span>
              <button onClick={handleSignOut}>Sign out</button>
            </div>
          ) : (
            <Link className="icon-btn hide-on-mobile" to="/login" aria-label="Sign in"><AccountIcon /></Link>
          )}
          <button
            className="menu-toggle icon-btn"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <CloseIcon /> : <MenuIcon />}
          </button>
        </div>
      </div>
    </header>
  )
}