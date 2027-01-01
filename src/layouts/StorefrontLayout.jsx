import { useEffect, useLayoutEffect, useRef } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Header from '../components/Header'
import MobileMenu from '../components/MobileMenu'
import Footer from '../components/Footer'
import Announcement from '../components/Announcement'
import CartDrawer from '../components/CartDrawer'
import SearchOverlay from '../components/SearchOverlay'
import Toast from '../components/Toast'
import EditModeToggle from '../components/EditModeToggle'
import { useUI } from '../context/UIContext'
import { useLogVisit } from '../hooks/useLogVisit'
import { usePixelPageView } from '../hooks/usePixelPageView'

export default function StorefrontLayout() {
  const { cartOpen, searchOpen, mobileMenuOpen, closeAll } = useUI()
  const { pathname } = useLocation()
  const overlayActive = cartOpen || searchOpen || mobileMenuOpen
  const chromeRef = useRef(null)

  useLogVisit()
  usePixelPageView()

  useEffect(() => {
    document.body.style.overflow = overlayActive ? 'hidden' : ''
  }, [overlayActive])

  useEffect(() => {
    closeAll()
    window.scrollTo(0, 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  // Every page pads its content down by --header-h to clear the fixed
  // announcement + header bar. That bar's real height isn't a constant —
  // it grows whenever the announcement text wraps onto a second line on a
  // narrow screen — so a hardcoded value either leaves a gap (too tall)
  // or lets content start under the bar (too short). Measuring the actual
  // rendered height here keeps every page's padding correct at any
  // viewport width, without guessing.
  //
  // This has to run in useLayoutEffect, not useEffect: useEffect fires
  // after the browser has already painted, so on the very first load
  // there was one visible frame using the CSS fallback value before the
  // real height landed — on a slow phone (or a screenshot taken at just
  // the wrong moment) that frame is what the client saw, with page
  // content clipped under the header. useLayoutEffect runs synchronously
  // before paint, so the correct value is in place for the very first
  // frame instead of a follow-up one.
  //
  // The webfonts (loaded with font-display: swap in index.html) are a
  // second source of the same bug: text first paints in a fallback
  // system font, then swaps to the real one once it loads, which can
  // change how the announcement bar wraps — from one line to two — well
  // after this effect's first measurement. Re-measuring once the fonts
  // are actually ready closes that gap too.
  useLayoutEffect(() => {
    const node = chromeRef.current
    if (!node) return
    const setVar = () => {
      document.documentElement.style.setProperty('--header-h', `${node.offsetHeight}px`)
    }
    setVar()
    const ro = new ResizeObserver(setVar)
    ro.observe(node)
    window.addEventListener('resize', setVar)
    if (document.fonts?.ready) document.fonts.ready.then(setVar)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', setVar)
    }
  }, [])

  return (
    <>
      <a href="#main-content" className="skip-link">Skip to content</a>
      <div className="grain" />
      <div className={`overlay-scrim ${overlayActive ? 'show' : ''}`} onClick={closeAll} />
      <div ref={chromeRef} className="site-chrome-fixed">
        <Announcement />
        <Header />
      </div>
      {/* Rendered as a sibling of site-chrome-fixed, not inside it: that
          wrapper is position:fixed with its own z-index, which makes it a
          stacking context, so anything nested inside it is capped at that
          context's stacking level no matter what z-index it declares
          itself. The mobile menu used to live inside Header (and so inside
          that wrapper), which meant its z-index:900 only ever competed
          against the header's other children — against the rest of the
          page it was still stuck at the wrapper's z-index:500, one level
          below overlay-scrim's 600. The panel rendered, but the scrim
          painted over it and ate every tap, which is why it looked dead
          and grey instead of like an open menu. Moving it out here, next
          to the other overlay panels that already work correctly
          (SearchOverlay, CartDrawer), puts its z-index back in the
          document's real stacking order. */}
      <MobileMenu />
      <SearchOverlay />
      <CartDrawer />
      <main id="main-content">
        <Outlet />
      </main>
      <Footer />
      <Toast />
      <EditModeToggle />
    </>
  )
}

