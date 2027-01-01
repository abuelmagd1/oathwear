import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useUI } from '../context/UIContext'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { useProducts } from '../context/ProductsContext'
import { colorHex, productImageMeta } from '../data/products'
import { formatPrice } from '../lib/currency'
import Garment from './Garment'
import { SearchIcon } from './Icons'
import { useImageOk } from '../hooks/useImageOk'

const SUGGESTIONS = ['men\'s set', 'women\'s set', 'black', 'ganzari', 'essential set', 'flex set']

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Plain .includes() would let a search for "men" (or "men's set") match
// "Women's Scrubs" / "Women's Sets" too — "women's" contains "men's" as
// a raw substring, purely by spelling coincidence. Requiring a real word
// boundary right before the match (\b) rules that out: the "m" inside
// "women" is preceded by "o", a word character, so there's no boundary
// there, and the regex correctly skips it — while a genuine word start,
// like the "M" in "Men's Scrubs", still matches fine.
function matchesQuery(text, query) {
  if (!text || !query) return false
  return new RegExp(`\\b${escapeRegExp(query)}`, 'i').test(text)
}

function ResultMedia({ photo, type, color }) {
  const [photoOk, , markPhotoFailed] = useImageOk(photo?.url)
  if (photo && photoOk) {
    return <img src={photo.url} alt="" onError={markPhotoFailed} style={{ width: '100%', height: 'auto', display: 'block' }} />
  }
  return <Garment type={type} color={color} />
}

export default function SearchOverlay() {
  const { searchOpen, setSearchOpen } = useUI()
  const { products, loading } = useProducts()
  const [q, setQ] = useState('')
  const inputRef = useRef(null)
  const panelRef = useFocusTrap(searchOpen)

  useEffect(() => {
    if (searchOpen) {
      const t = setTimeout(() => inputRef.current?.focus(), 100)
      return () => clearTimeout(t)
    } else {
      setQ('')
    }
  }, [searchOpen])

  const trimmed = q.trim()
  const results = trimmed
    ? products.filter(p =>
        matchesQuery(p.name, trimmed) ||
        matchesQuery(p.categoryLabel, trimmed) ||
        matchesQuery(p.gender, trimmed) ||
        p.colors.some(c => matchesQuery(c, trimmed))
      )
    : []

  return (
    <div className={`search-overlay ${searchOpen ? 'open' : ''}`} role="dialog" aria-modal="true" aria-label="Search" ref={panelRef} inert={searchOpen ? undefined : ''}>
      <div className="search-inner">
        <div className="search-input-row">
          <SearchIcon />
          <input
            ref={inputRef}
            type="text"
            placeholder="Search products, sets…"
            autoComplete="off"
            value={q}
            onChange={e => setQ(e.target.value)}
            maxLength={80}
            aria-label="Search products"
          />
          <button className="search-close" onClick={() => setSearchOpen(false)} aria-label="Close search">
            <span className="search-close-key">ESC</span>
            <span className="search-close-x">✕</span>
          </button>
        </div>

        {!trimmed && (
          <div className="search-suggest">
            {SUGGESTIONS.map(s => <button key={s} onClick={() => setQ(s)}>{s}</button>)}
          </div>
        )}

        {trimmed && (
          <div className="search-results" aria-live="polite">
            {loading && (
              <p style={{ color: 'var(--muted)', fontSize: 13, padding: '16px 0' }}>Loading products…</p>
            )}
            {!loading && results.length === 0 && (
              <p style={{ color: 'var(--muted)', fontSize: 13, padding: '16px 0' }}>No results for "{trimmed}" — try "men's" or "black".</p>
            )}
            {!loading && results.map(p => {
              const photo = productImageMeta(p, p.colors[0])
              return (
                <Link key={p.id} to={`/product/${p.slug}`} className="sr-item" onClick={() => setSearchOpen(false)}>
                  <div className="sr-media">
                    <ResultMedia photo={photo} type={p.type} color={colorHex(p, p.colors[0])} />
                  </div>
                  <div><h6>{p.name}</h6><span>{p.categoryLabel} · {formatPrice(p.price)}</span></div>
                </Link>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}