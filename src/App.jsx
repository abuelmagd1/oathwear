import { Suspense, lazy, useEffect } from 'react'
import { Routes, Route } from 'react-router-dom'
import StorefrontLayout from './layouts/StorefrontLayout'
import AdminLayout from './layouts/AdminLayout'
import AdminGuard from './components/AdminGuard'
import Home from './pages/Home'
import Shop from './pages/Shop'
import Product from './pages/Product'
import Cart from './pages/Cart'
import Wishlist from './pages/Wishlist'
import Checkout from './pages/Checkout'
import OrderConfirmation from './pages/OrderConfirmation'
import Login from './pages/Login'
import Register from './pages/Register'
import Refer from './pages/Refer'
import MyOrders from './pages/MyOrders'
import About from './pages/About'
import FabricPage from './pages/FabricPage'
import Contact from './pages/Contact'
import FAQ from './pages/FAQ'
import SizeGuidePage from './pages/SizeGuidePage'
import ShippingReturns from './pages/ShippingReturns'
import LegalPage from './pages/LegalPage'
import NotFound from './pages/NotFound'
import Reviews from './pages/Reviews'
import LeaveReview from './pages/LeaveReview'
import TrackOrder from './pages/TrackOrder'
import BulkOrder from './pages/BulkOrder'
import PushKeepAlive from './components/PushKeepAlive'

// Every admin page is lazy-loaded as its own chunk, loaded only once
// someone actually navigates to /admin. Before this, all nine admin pages
// (plus AdminProductForm's background-removal dependency — a multi-MB
// browser ML model) were bundled into the SAME main JS file every
// storefront visitor downloads on their very first visit, even though a
// regular customer never touches any of it. That's what was making the
// site feel like it "hangs" on first open, especially on a slower
// connection: everyone was paying the admin panel's weight up front.
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'))
const AdminProducts = lazy(() => import('./pages/admin/AdminProducts'))
const AdminProductForm = lazy(() => import('./pages/admin/AdminProductForm'))
const AdminOrders = lazy(() => import('./pages/admin/AdminOrders'))
const AdminBulkOrders = lazy(() => import('./pages/admin/AdminBulkOrders'))
const AdminStockNotifications = lazy(() => import('./pages/admin/AdminStockNotifications'))
const AdminRecompressImages = lazy(() => import('./pages/admin/AdminRecompressImages'))
const AdminStatistics = lazy(() => import('./pages/admin/AdminStatistics'))
const AdminMarketing = lazy(() => import('./pages/admin/AdminMarketing'))
const AdminCoupons = lazy(() => import('./pages/admin/AdminCoupons'))
const AdminOffers = lazy(() => import('./pages/admin/AdminOffers'))
const AdminShipping = lazy(() => import('./pages/admin/AdminShipping'))
const AdminContent = lazy(() => import('./pages/admin/AdminContent'))
const AdminReviews = lazy(() => import('./pages/admin/AdminReviews'))
const AdminNotifications = lazy(() => import('./pages/admin/AdminNotifications'))

const PRIVACY_COPY = [
  'This is placeholder privacy policy content — it accurately describes what the store currently does, but it has not been reviewed by a lawyer. Replace it with policy language reviewed by counsel before relying on it.',
  'OATHWEAR is a live store and does collect and store personal data: the name, email, phone number, and shipping address you provide at checkout or when creating an account, and the details of any order you place (items, price, payment method, and — for e-wallet/InstaPay orders — the payment reference you submit).',
  'This data is used to process, ship, and follow up on your order, and to let you sign in and see your own order history. It is not sold to third parties.',
  'This site uses the Meta (Facebook) Pixel to measure how our ads perform: it records which pages you view and whether you add to cart, start checkout, or complete a purchase, and shares that activity with Meta. It does not receive your name, email, phone number, or address.',
  'Your browser also keeps some information locally (cart and wishlist contents) so they persist between visits on this device.',
  'To ask what data is held about you, or to request it be deleted, contact us on WhatsApp using the link in the footer.'
]
const TERMS_COPY = [
  'This is placeholder terms-of-service content — it accurately describes how this store currently operates, but it has not been reviewed by a lawyer. Replace it with terms reviewed by counsel before relying on it.',
  'This is a live storefront: orders placed here are real, and payment (cash on delivery, e-wallet, or InstaPay, as selected at checkout) is required as described at checkout.',
  'Placing an order is an offer to buy, which OATHWEAR may decline or cancel — for example if an item sells out before an order can be confirmed, or if a listed price or description was clearly a mistake. If that happens on an order you already paid for, you will be offered a refund or replacement.',
  'For disputes about an order, contact us on WhatsApp using the link in the footer before opening a payment dispute elsewhere, so we can look into it directly.'
]

export default function App() {
  // Reaching this line at all means the current page loaded and rendered
  // successfully, so any stale-chunk auto-reload the ErrorBoundary did
  // earlier this session has served its purpose. Clearing the flag here
  // (rather than never, or on a timer) means a *future* deploy can still
  // trigger exactly one more automatic reload if it hits the same error,
  // instead of that protection only ever firing once per browser tab.
  useEffect(() => {
    sessionStorage.removeItem('ow_chunk_reload')
  }, [])

  return (
    <>
    <PushKeepAlive />
    <Routes>
      <Route element={<StorefrontLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/shop" element={<Shop />} />
        <Route path="/product/:slug" element={<Product />} />
        <Route path="/cart" element={<Cart />} />
        <Route path="/wishlist" element={<Wishlist />} />
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/order-confirmation" element={<OrderConfirmation />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/refer" element={<Refer />} />
        <Route path="/my-orders" element={<MyOrders />} />
        <Route path="/about" element={<About />} />
        <Route path="/fabric" element={<FabricPage />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/faq" element={<FAQ />} />
        <Route path="/size-guide" element={<SizeGuidePage />} />
        <Route path="/shipping-returns" element={<ShippingReturns />} />
        <Route path="/privacy" element={<LegalPage title="Privacy Policy" slug="privacy" paragraphs={PRIVACY_COPY} />} />
        <Route path="/terms" element={<LegalPage title="Terms of Service" slug="terms" paragraphs={TERMS_COPY} />} />
        <Route path="/reviews" element={<Reviews />} />
        <Route path="/leave-review" element={<LeaveReview />} />
        <Route path="/track-order" element={<TrackOrder />} />
        <Route path="/bulk-orders" element={<BulkOrder />} />
        <Route path="*" element={<NotFound />} />
      </Route>

      <Route path="/admin" element={<AdminGuard><AdminLayout /></AdminGuard>}>
        <Route index element={<Suspense fallback={<div className="page-loading">Loading…</div>}><AdminDashboard /></Suspense>} />
        <Route path="products" element={<Suspense fallback={<div className="page-loading">Loading…</div>}><AdminProducts /></Suspense>} />
        <Route path="products/new" element={<Suspense fallback={<div className="page-loading">Loading…</div>}><AdminProductForm /></Suspense>} />
        <Route path="products/:id" element={<Suspense fallback={<div className="page-loading">Loading…</div>}><AdminProductForm /></Suspense>} />
        <Route path="orders" element={<Suspense fallback={<div className="page-loading">Loading…</div>}><AdminOrders /></Suspense>} />
        <Route path="bulk-orders" element={<Suspense fallback={<div className="page-loading">Loading…</div>}><AdminBulkOrders /></Suspense>} />
        <Route path="restock-requests" element={<Suspense fallback={<div className="page-loading">Loading…</div>}><AdminStockNotifications /></Suspense>} />
        <Route path="recompress-images" element={<Suspense fallback={<div className="page-loading">Loading…</div>}><AdminRecompressImages /></Suspense>} />
        <Route path="statistics" element={<Suspense fallback={<div className="page-loading">Loading…</div>}><AdminStatistics /></Suspense>} />
        <Route path="marketing" element={<Suspense fallback={<div className="page-loading">Loading…</div>}><AdminMarketing /></Suspense>} />
        <Route path="coupons" element={<Suspense fallback={<div className="page-loading">Loading…</div>}><AdminCoupons /></Suspense>} />
        <Route path="offers" element={<Suspense fallback={<div className="page-loading">Loading…</div>}><AdminOffers /></Suspense>} />
        <Route path="shipping" element={<Suspense fallback={<div className="page-loading">Loading…</div>}><AdminShipping /></Suspense>} />
        <Route path="content" element={<Suspense fallback={<div className="page-loading">Loading…</div>}><AdminContent /></Suspense>} />
        <Route path="reviews" element={<Suspense fallback={<div className="page-loading">Loading…</div>}><AdminReviews /></Suspense>} />
        <Route path="notifications" element={<Suspense fallback={<div className="page-loading">Loading…</div>}><AdminNotifications /></Suspense>} />
      </Route>
    </Routes>
    </>
  )
}
