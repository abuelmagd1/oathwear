import Reveal from './Reveal'
import ProductCard from './ProductCard'
import EditableText from './EditableText'

export default function ProductGrid({ products, onReset }) {
  if (!products.length) {
    return (
      <div className="no-results">
        <h3><EditableText id="shop_noresults_title" fallback="No products found" /></h3>
        <p><EditableText id="shop_noresults_sub" fallback="Try adjusting your filters or search for a different term." /></p>
        {onReset && <button className="btn btn-outline" onClick={onReset}>Clear all filters</button>}
      </div>
    )
  }
  return (
    <div className="grid-products">
      {products.map((p, i) => (
        <Reveal key={p.id} delay={(i % 3) * 0.08}>
          {/* Only the first row (roughly what's visible without scrolling,
              on any layout from 1 to 3 columns) gets fetch priority — the
              browser fetches these ahead of less urgent things on the
              page (fonts, below-the-fold images) instead of treating
              every image on the grid as equally important. */}
          <ProductCard product={p} priority={i < 6} />
        </Reveal>
      ))}
    </div>
  )
}
