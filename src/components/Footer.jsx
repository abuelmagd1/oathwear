import { Link } from 'react-router-dom'
import { BRAND_INSTAGRAM, BRAND_FACEBOOK, BRAND_TIKTOK } from '../data/brandLinks'
import EditableText from './EditableText'
import { useUI } from '../context/UIContext'

export default function Footer() {
  const { theme } = useUI()
  // Same reasoning as the header: .site-footer's background is
  // --bg-secondary, which flips between a light and a dark color with
  // the theme, so the logo mark has to flip with it too.
  const logoSrc = theme === 'dark' ? '/logo-mark.png' : '/logo-mark-dark.png'

  return (
    <>
      <footer className="site-footer">
        <div className="wrap foot-top">
          <div className="foot-brand">
            <Link to="/"><img src={logoSrc} alt="OATHWEAR" /></Link>
            <p><EditableText id="footer_tagline" fallback="Medical apparel engineered for the shift. Designed alongside the people who wear it." /></p>
          </div>
          <div className="foot-col">
            <h5 className="foot-label">SHOP</h5>
            <Link to="/shop?category=women">Women</Link>
            <Link to="/shop?category=men">Men</Link>
            <Link to="/shop?sort=Newest">New collection</Link>
          </div>
          <div className="foot-col">
            <h5 className="foot-label">Support</h5>
            <Link to="/contact">Contact us</Link>
            <Link to="/faq">FQA</Link>
            <Link to="/shipping-returns">Shipping</Link>
            <Link to="/size-guide">Size guide</Link>
          </div>
          <div className="foot-col">
            <h5 className="foot-label">Company</h5>
            <Link to="/about">About us</Link>
            <Link to="/fabric">Our fabric</Link>
            <Link to="/privacy">Privacy policy</Link>
            <Link to="/terms">Terms&Conditions</Link>
          </div>
          <div className="foot-col">
            <h5 className="foot-label">Follow</h5>
            <a href={BRAND_INSTAGRAM} target="_blank" rel="noopener noreferrer">instagram</a>
            <a href={BRAND_FACEBOOK} target="_blank" rel="noopener noreferrer">Facebook</a>
            <a href={BRAND_TIKTOK} target="_blank" rel="noopener noreferrer">Tiktok</a>
          </div>
        </div>
        <div className="wrap foot-bottom">
          <span><EditableText id="footer_copyright" fallback={`© ${new Date().getFullYear()} OATHWEAR. All rights reserved.`} /></span>
        </div>
      </footer>
    </>
  )
}
