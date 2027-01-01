export default function ProductGridSkeleton({ count = 6 }) {
  return (
    <div className="grid-products" aria-busy="true" aria-label="Loading products">
      {Array.from({ length: count }).map((_, i) => (
        <div className="p-card skeleton-card" key={i}>
          <div className="p-media skeleton-shimmer" />
          <div className="p-info">
            <div>
              <div className="skeleton-line skeleton-shimmer" style={{ width: '70%', height: 18 }} />
              <div className="skeleton-line skeleton-shimmer" style={{ width: '40%', height: 11, marginTop: 8 }} />
            </div>
            <div className="skeleton-line skeleton-shimmer" style={{ width: 40, height: 14 }} />
          </div>
        </div>
      ))}
    </div>
  )
}

