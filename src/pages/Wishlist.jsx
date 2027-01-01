import { Link } from 'react-router-dom'
import { useProducts } from '../context/ProductsContext'
import { useWishlist } from '../context/WishlistContext'
import ProductCard from '../components/ProductCard'
import ProductGridSkeleton from '../components/ProductGridSkeleton'
import Reveal from '../components/Reveal'
import BackButton from '../components/BackButton'
import EditableText from '../components/EditableText'

export default function Wishlist() {
  const { products, loading } = useProducts()
  const { ids } = useWishlist()
  const items = products.filter(p => ids.includes(p.id))

  if (loading) {
    return (
      <div className="wrap">
        <div className="page-header" style={{ padding: 'calc(var(--header-h) + 50px) 0 40px', border: 'none' }}>
          <BackButton fallback="/" />
          <h1>Your Wishlist</h1>
        </div>
        <div style={{ paddingTop: 0 }}><ProductGridSkeleton count={4} /></div>
      </div>
    )
  }

  if (items.length === 0) {
    return (
      <div className="wrap empty-state" style={{ paddingTop: 'calc(var(--header-h) + 90px)' }}>
        <BackButton fallback="/" />
        <h2><EditableText id="wishlist_empty_title" fallback="Your wishlist is empty" /></h2>
        <p><EditableText id="wishlist_empty_sub" fallback="Tap the heart on any set to save it here." /></p>
        <Link to="/shop" className="btn btn-primary">Browse Sets</Link>
      </div>
    )
  }

  return (
    <div className="wrap">
      <div className="page-header" style={{ padding: 'calc(var(--header-h) + 50px) 0 40px', border: 'none' }}>
        <BackButton fallback="/" />
        <div className="breadcrumb"><Link to="/">Home</Link> / <span>Wishlist</span></div>
        <h1><EditableText id="wishlist_title" fallback="Your Wishlist" /></h1>
        <p>{items.length} saved {items.length === 1 ? 'item' : 'items'}</p>
      </div>
      <div className="wishlist-grid" style={{ paddingTop: 0 }}>
        {items.map((p, i) => (
          <Reveal key={p.id} delay={(i % 4) * 0.06}><ProductCard product={p} /></Reveal>
        ))}
      </div>
    </div>
  )
}

