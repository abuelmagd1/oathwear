import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CATEGORIES, COLORS, SIZES, colorHex } from '../data/products'
import BackButton from '../components/BackButton'
import { useProducts } from '../context/ProductsContext'
import ProductGrid from '../components/ProductGrid'
import ProductGridSkeleton from '../components/ProductGridSkeleton'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { CloseIcon } from '../components/Icons'
import EditableText from '../components/EditableText'

const SORTS = ['Featured', 'Best Selling', 'Newest', 'Price: Low to High', 'Price: High to Low']

export default function Shop() {
  const { products, loading, showBackendNotice } = useProducts()
  const [params, setParams] = useSearchParams()
  const activeCategory = params.get('category') || 'all'
  const [sort, setSort] = useState('Featured')
  const [colorFilter, setColorFilter] = useState([])
  const [sizeFilter, setSizeFilter] = useState([])
  const [visibleCount, setVisibleCount] = useState(9)
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)
  const drawerRef = useFocusTrap(mobileFiltersOpen)

  useEffect(() => {
    if (!mobileFiltersOpen) return
    function onKeyDown(e) { if (e.key === 'Escape') setMobileFiltersOpen(false) }
    document.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
    }
  }, [mobileFiltersOpen])

  function setCategory(slug) {
    if (slug === 'all') setParams({})
    else setParams({ category: slug })
    setVisibleCount(9)
    // Switching category only changes the query string, not the route
    // itself, so the layout's route-change scroll-to-top (keyed on
    // pathname) never fires here — without this, picking a new category
    // while scrolled down swaps the results invisibly below the fold.
    // Instant, not smooth, to match how the route-change one behaves.
    window.scrollTo(0, 0)
  }

  function toggleColor(c) {
    setColorFilter(prev => prev.includes(c) ? prev.filter(x => x !== c) : [...prev, c])
    setVisibleCount(9)
  }
  function toggleSize(s) {
    setSizeFilter(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s])
    setVisibleCount(9)
  }

  const filtersActive = colorFilter.length > 0 || sizeFilter.length > 0
  const activeFilterCount = colorFilter.length + sizeFilter.length

  function clearFilters() {
    setColorFilter([])
    setSizeFilter([])
    setVisibleCount(9)
  }

  const filtered = useMemo(() => {
    let list = products.filter(p => {
      if (activeCategory !== 'all' && p.category !== activeCategory) return false
      if (colorFilter.length && !p.colors.some(c => colorFilter.includes(c))) return false
      if (sizeFilter.length) {
        const hasSize = p.colors.some(c => sizeFilter.some(s => (p.variants[c]?.[s] ?? 0) > 0))
        if (!hasSize) return false
      }
      return true
    })
    switch (sort) {
      case 'Best Selling': list = [...list].sort((a, b) => (b.bestSeller ? 1 : 0) - (a.bestSeller ? 1 : 0) || b.reviews - a.reviews); break
      case 'Newest': list = [...list].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)); break
      case 'Price: Low to High': list = [...list].sort((a, b) => a.price - b.price); break
      case 'Price: High to Low': list = [...list].sort((a, b) => b.price - a.price); break
      default: list = [...list].sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0))
    }
    return list
  }, [products, activeCategory, colorFilter, sizeFilter, sort])

  const categoryLabel = CATEGORIES.find(c => c.slug === activeCategory)?.name || 'All Sets'
  const visible = filtered.slice(0, visibleCount)

  // The color filter list is built from whatever colors actually exist in
  // the live catalog — including any custom colors an admin has added to a
  // product — rather than the small built-in palette, so a new color shows
  // up here the moment a product uses it.
  const availableColors = useMemo(() => {
    const seen = new Map()
    products.forEach(p => {
      p.colors.forEach(name => {
        if (!seen.has(name)) seen.set(name, colorHex(p, name))
      })
    })
    if (seen.size === 0) Object.entries(COLORS).forEach(([name, hex]) => seen.set(name, hex))
    return Array.from(seen.entries())
  }, [products])

  // Sizes and colors are now the same kind of control: a large, labelled
  // toggle chip. That drops the tiny native checkboxes (hard to tap, and
  // visually out of step with the swatches) and gives the color dots a
  // name, so two similar shades (e.g. two blacks) can be told apart
  // without hovering for a tooltip that touch screens don't have.
  const filterControls = (
    <>
      <div className="filter-group">
        <h5>Color {colorFilter.length > 0 && <span className="filter-group-count">{colorFilter.length}</span>}</h5>
        <div className="filter-chips">
          {availableColors.map(([name, hex]) => (
            <button
              key={name}
              type="button"
              className={`filter-chip ${colorFilter.includes(name) ? 'active' : ''}`}
              aria-pressed={colorFilter.includes(name)}
              onClick={() => toggleColor(name)}
            >
              <span className="dot" style={{ background: hex }} aria-hidden="true" />
              {name}
            </button>
          ))}
        </div>
      </div>
      <div className="filter-group">
        <h5>Size {sizeFilter.length > 0 && <span className="filter-group-count">{sizeFilter.length}</span>}</h5>
        <div className="filter-chips">
          {SIZES.map(s => (
            <button
              key={s}
              type="button"
              className={`filter-chip ${sizeFilter.includes(s) ? 'active' : ''}`}
              aria-pressed={sizeFilter.includes(s)}
              onClick={() => toggleSize(s)}
            >
              {s}
            </button>
          ))}
        </div>
      </div>
    </>
  )

  return (
    <>
      <div className="page-header">
        <div className="wrap">
          <BackButton fallback="/" />
          <div className="breadcrumb"><Link to="/">Home</Link> / <span>Shop</span> {activeCategory !== 'all' && <>/ <span>{categoryLabel}</span></>}</div>
          <h1>{categoryLabel}</h1>
          <p><EditableText id="shop_header_sub" fallback="Complete medical scrub sets — top and pants, matched and sold together." /></p>
        </div>
      </div>

      <div className="wrap section-sm">
        {/* Single toolbar row: a category dropdown on the left (replacing
            the old row of tabs) and the sort dropdown + one "Filters"
            trigger on the right (replacing the always-open sidebar) — the
            same Color/Size controls now live only in the drawer this
            trigger opens, on every screen size, not just narrow ones. */}
        <div className="shop-toolbar">
          <div className="shop-toolbar-left">
            <select className="sort-select category-select" value={activeCategory} onChange={e => setCategory(e.target.value)} aria-label="Filter by category">
              <option value="all">All</option>
              {CATEGORIES.map(c => (
                <option key={c.slug} value={c.slug}>{c.name}</option>
              ))}
            </select>
            <span className="shop-count">{loading ? 'Loading…' : `${filtered.length} ${filtered.length === 1 ? 'result' : 'results'}`}</span>
          </div>
          <div className="shop-toolbar-right">
            <select className="sort-select" value={sort} onChange={e => setSort(e.target.value)} aria-label="Sort products">
              {SORTS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            <button type="button" className="filter-trigger" onClick={() => setMobileFiltersOpen(true)}>
              <svg viewBox="0 0 20 20"><path d="M3 5h14M6 10h8M9 15h2" /></svg>
              Filters
              {activeFilterCount > 0 && <span className="count">{activeFilterCount}</span>}
            </button>
          </div>
        </div>

        {filtersActive && (
          <div className="active-filters" aria-label="Applied filters">
            {colorFilter.map(c => (
              <button key={`c-${c}`} type="button" className="active-chip" onClick={() => toggleColor(c)} aria-label={`Remove color filter ${c}`}>
                {c} <CloseIcon />
              </button>
            ))}
            {sizeFilter.map(s => (
              <button key={`s-${s}`} type="button" className="active-chip" onClick={() => toggleSize(s)} aria-label={`Remove size filter ${s}`}>
                {s} <CloseIcon />
              </button>
            ))}
            <button type="button" className="clear-filters-btn" onClick={clearFilters}>Clear all</button>
          </div>
        )}

        {showBackendNotice && (
          <div className="notice-banner warning" style={{ marginBottom: 20 }}>
            <p>We couldn't reach live inventory right now, so prices and stock shown may be slightly out of date.</p>
          </div>
        )}

        {loading ? (
          <ProductGridSkeleton count={6} />
        ) : (
          <ProductGrid products={visible} onReset={filtersActive ? clearFilters : null} />
        )}

        {!loading && visibleCount < filtered.length && (
          <div className="load-more">
            <button className="btn btn-outline" onClick={() => setVisibleCount(v => v + 9)}>Load More</button>
          </div>
        )}
      </div>

      <div className={`filter-drawer-scrim ${mobileFiltersOpen ? 'show' : ''}`} onClick={() => setMobileFiltersOpen(false)} />
      <div className={`filter-drawer ${mobileFiltersOpen ? 'open' : ''}`} role="dialog" aria-modal="true" aria-label="Filters" ref={drawerRef} inert={mobileFiltersOpen ? undefined : ''}>
        <span className="filter-drawer-grip" aria-hidden="true" />
        <div className="filter-drawer-head">
          <h3>Filters</h3>
          <button className="drawer-close" onClick={() => setMobileFiltersOpen(false)} aria-label="Close filters"><CloseIcon /></button>
        </div>
        <div className="filter-drawer-body">
          {filterControls}
        </div>
        <div className="filter-drawer-foot">
          <button className="btn btn-outline" style={{ flex: 1, justifyContent: 'center' }} onClick={clearFilters} disabled={!filtersActive}>Clear</button>
          <button className="btn btn-primary" style={{ flex: 1, justifyContent: 'center' }} onClick={() => setMobileFiltersOpen(false)}>{filtered.length === 0 ? 'No matches' : `Show ${filtered.length} ${filtered.length === 1 ? 'Result' : 'Results'}`}</button>
        </div>
      </div>
    </>
  )
}