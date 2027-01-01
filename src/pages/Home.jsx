import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Reveal from '../components/Reveal'
import Garment from '../components/Garment'
import ProductGrid from '../components/ProductGrid'
import { COLORS } from '../data/products'
import { useProducts } from '../context/ProductsContext'
import { useSiteContent } from '../context/SiteContentContext'
import { useReviews } from '../context/ReviewsContext'
import { useProductPhotoPool } from '../hooks/useProductPhotoPool'
import RotatingImage from '../components/RotatingImage'
import { useImageOk } from '../hooks/useImageOk'
import ProductGridSkeleton from '../components/ProductGridSkeleton'
import HomeOffers from '../components/HomeOffers'
import EditableText from '../components/EditableText'
import ReviewsCarousel from '../components/ReviewsCarousel'
import { ArrowIcon, StarIcon } from '../components/Icons'
import heroPlaceholder from '../assets/hero-placeholder.png'

const COLLECTIONS = [
  { to: '/shop?category=men', name: "Men's Set", meta: '1 Style', big: true, color: COLORS.Ganzari, type: 'top', category: 'men' },
  { to: '/shop?category=women', name: "Women's Sets", meta: '2 Styles', color: COLORS.Black, type: 'top', category: 'women' }
]

function CollectionTile({ c, i, photos, poolLoading }) {
  const illustration = <div className="garment-wrap"><Garment type={c.type} color={c.color} /></div>
  return (
    <Reveal as={Link} to={c.to} variant="scale" delay={i * 0.08} className={`coll-tile ${c.big ? 'big' : 'small'}`}>
      <RotatingImage
        photos={photos}
        alt={c.name}
        loading={poolLoading}
        fallback={illustration}
      />
      <div className="coll-caption">
        <span className="coll-name">{c.name}</span>
        <span className="coll-meta">{c.meta} <ArrowIcon /></span>
      </div>
    </Reveal>
  )
}

export default function Home() {
  const [heroIn, setHeroIn] = useState(false)
  const { products, loading } = useProducts()
  const { getImageMeta, loading: contentLoading } = useSiteContent()
  const { photos: menPhotos, loading: menLoading } = useProductPhotoPool('men')
  const { photos: womenPhotos, loading: womenLoading } = useProductPhotoPool('women')
  const { photos: heroPhotos, loading: heroPoolLoading } = useProductPhotoPool(null)
  const collectionPhotos = { men: menPhotos, women: womenPhotos }
  const collectionLoading = { men: menLoading, women: womenLoading }
  const { reviews: liveReviews, average: reviewsAverage } = useReviews()
  const heroPhoto = getImageMeta('hero')
  const [heroPhotoOk, heroPhotoLoaded, markHeroPhotoFailed] = useImageOk(heroPhoto?.url)

  // Whether we'll end up falling back to the general product photo pool
  // for the hero (no specific hero photo assigned, or it's broken) —
  // known as soon as content settings finish loading, well before the
  // pool's own photos are ready to show.
  const usingHeroPool = !contentLoading && (!heroPhoto || !heroPhotoOk)
  // Tracked the exact same way heroPhoto itself is: this is what closes
  // the last gap. RotatingImage preloads its whole photo list before
  // ever swapping between them, but mounting it fresh at an arbitrary
  // moment doesn't wait for that — it shows its own illustration
  // fallback until its own preload catches up, which is this same bug
  // relocated rather than fixed. Confirming the pool's first photo is
  // already loaded before we ever mount RotatingImage means that by the
  // time it does mount, the browser already has this exact URL decoded
  // and cached, so its internal preload effect resolves off an
  // already-warm cache rather than a real network fetch.
  const [heroPoolFirstOk, heroPoolFirstLoaded] = useImageOk(usingHeroPool ? heroPhotos[0]?.url : null)

  // The bundled placeholder photo (src/assets/hero-placeholder.png) shows
  // for at least 5 seconds no matter what — a deliberate minimum, not a
  // loading state to skip past as soon as possible. What used to happen:
  // at exactly 5s this switched away from the placeholder regardless of
  // whether the real hero photo had actually finished loading, which
  // meant showing the Garment illustration — a completely different box
  // — for however long was left until the real photo arrived. On mobile,
  // the hero visual sits directly above the rest of the homepage's copy
  // (it's reordered above via CSS), so that box appearing and
  // disappearing is what made the whole page feel like it jumped. Now
  // there are only ever two states: placeholder, or a real, confirmed-
  // loaded photo — the illustration never appears as a mid-swap step.
  // The placeholder just keeps showing past the 5s mark until a real
  // photo (the specific hero photo, or the pool's first photo) is
  // genuinely ready, however long that takes, so the one swap that does
  // happen is always straight from one already-loaded photo to another.
  const [placeholderMinTimeElapsed, setPlaceholderMinTimeElapsed] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => setHeroIn(true), 120)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    const t = setTimeout(() => setPlaceholderMinTimeElapsed(true), 5000)
    return () => clearTimeout(t)
  }, [])

  const showRealHeroPhoto = placeholderMinTimeElapsed && heroPhoto && heroPhotoOk && heroPhotoLoaded
  const showHeroPoolRotation = placeholderMinTimeElapsed && usingHeroPool && !heroPoolLoading
    && heroPhotos.length > 0 && heroPoolFirstOk && heroPoolFirstLoaded

  const featuredOrBestSeller = products.filter(p => p.bestSeller || p.featured)
const bestSellers = (featuredOrBestSeller.length > 0 ? featuredOrBestSeller : products).slice(0, 6)

  return (
    <>
      {/* ===== HERO ===== */}
      <section className={`hero ${heroIn ? 'hero-in' : ''}`}>
        <div className="chart-grid" />
        <div className="wrap hero-grid">
          <div className="hero-copy">
            <span className="eyebrow">
              <EditableText id="home_hero_eyebrow" fallback="OATHWEAR / Medical Apparel" />
            </span>
            <h1>
              <EditableText
                id="home_hero_headline"
                fallback="Built for the shift."
                as="span"
              >
                <span className="line"><span>Built</span></span>
                <span className="line"><span>for the <em>shift.</em></span></span>
              </EditableText>
            </h1>
            <p className="sub">
              <EditableText
                id="home_hero_sub"
                fallback="Premium medical scrub sets engineered for movement, comfort, and confidence — built for the people who keep moving."
                multiline
              />
            </p>
            <div className="hero-ctas">
              <Link to="/shop" className="btn btn-primary">Shop Sets</Link>
              <Link to="/shop?category=men" className="btn btn-outline">Explore the Collection</Link>
            </div>
            <div className="hero-stats">
              <div><b><EditableText id="home_hero_stat1_val" fallback="2-Way" /></b><span><EditableText id="home_hero_stat1_label" fallback="Stretch Weave" /></span></div>
              <div><b><EditableText id="home_hero_stat2_val" fallback="2" /></b><span><EditableText id="home_hero_stat2_label" fallback="Colorways" /></span></div>
              <div><b><EditableText id="home_hero_stat3_val" fallback="L, XL, 2XL" /></b><span><EditableText id="home_hero_stat3_label" fallback="Size Range" /></span></div>
            </div>
          </div>
          <div className="hero-visual">
            {showHeroPoolRotation ? (
              // No specific hero photo configured at all (as opposed to
              // one that's merely still loading) — cycle through the
              // general product photo pool instead. Its own illustration
              // fallback below only ever covers a genuinely empty pool,
              // never a "still loading" moment: showHeroPoolRotation
              // already confirmed the first photo is loaded before this
              // ever mounts, so by the time RotatingImage's own preload
              // effect runs, it's resolving off an already-warm cache.
              <RotatingImage
                photos={heroPhotos}
                alt="OATHWEAR"
                priority
                fallback={
                  <div className="hero-visual-frame">
                    <div className="chart-grid" />
                    <div className="garment-wrap"><Garment type="top" color={COLORS.Ganzari} /></div>
                  </div>
                }
              />
            ) : showRealHeroPhoto ? (
              <div className="natural-photo-frame hero-reveal">
                <img src={heroPhoto.url} alt="OATHWEAR hero" fetchpriority="high" onError={markHeroPhotoFailed} />
              </div>
            ) : (
              <div className="natural-photo-frame hero-reveal">
                <img src={heroPlaceholder} alt="OATHWEAR" fetchpriority="high" />
              </div>
            )}
          </div>
        </div>
      </section>

      <HomeOffers />

      {/* ===== COLLECTIONS ===== */}
      <section className="section">
        <div className="wrap">
          <Reveal className="page-header" style={{ padding: 0, border: 'none' }}>
            <span className="eyebrow">Featured Collections</span>
            <h2 style={{ fontFamily: 'var(--display)', fontSize: 'clamp(30px,3.4vw,46px)', fontWeight: 500, marginTop: 14, maxWidth: 560 }}>
              Two collections. One standard.
            </h2>
          </Reveal>
          <div className="collections-editorial">
            {COLLECTIONS.map((c, i) => (
              <CollectionTile key={c.name} c={c} i={i} photos={collectionPhotos[c.category]} poolLoading={collectionLoading[c.category]} />
            ))}
          </div>
        </div>
      </section>

      {/* ===== BEST SELLERS ===== */}
      <section className="section" style={{ background: 'var(--bg-secondary)' }}>
        <div className="wrap">
          <Reveal style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 50, gap: 20, flexWrap: 'wrap' }}>
            <div>
              <span className="eyebrow">Our Sets</span>
              <h2 style={{ fontFamily: 'var(--display)', fontSize: 'clamp(30px,3.4vw,46px)', fontWeight: 500, marginTop: 14 }}>The current lineup.</h2>
            </div>
            <Link to="/shop" className="btn-line">View All Sets</Link>
          </Reveal>
          {loading ? <ProductGridSkeleton count={3} /> : <ProductGrid products={bestSellers} />}
        </div>
      </section>

      {/* ===== REVIEWS ===== */}
      <section className="section" style={{ background: 'var(--bg-secondary)' }}>
        <div className="wrap">
          <Reveal style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 24, flexWrap: 'wrap' }}>
            <div>
              <span className="eyebrow">From the Floor</span>
              <h2 style={{ fontFamily: 'var(--display)', fontSize: 'clamp(28px,3.2vw,42px)', fontWeight: 500, marginTop: 14 }}>What the shift says.</h2>
            </div>
            {liveReviews.length > 0 && (
              <div className="rc-trust">
                <span className="rc-trust-score">{reviewsAverage.toFixed(1)}</span>
                <div className="rc-trust-meta">
                  <div className="review-stars">
                    {Array(5).fill(0).map((_, i) => <StarIcon key={i} style={{ opacity: i < Math.round(reviewsAverage) ? 1 : .2 }} />)}
                  </div>
                  <span className="rc-trust-count">{liveReviews.length} review{liveReviews.length === 1 ? '' : 's'}</span>
                </div>
              </div>
            )}
          </Reveal>
          {liveReviews.length > 0 && <ReviewsCarousel reviews={liveReviews.slice(0, 9)} />}
          <div style={{ display: 'flex', gap: 14, marginTop: 32, flexWrap: 'wrap' }}>
            <Link to="/leave-review" className="btn btn-primary">Leave a Review</Link>
            <Link to="/reviews" className="btn-line" style={{ display: 'inline-flex', alignItems: 'center' }}>See All Reviews</Link>
          </div>
        </div>
      </section>
    </>
  )
}