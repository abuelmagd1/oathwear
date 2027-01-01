import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabaseClient'
import { formatPrice } from '../../lib/currency'

const LOW_STOCK_THRESHOLD = 5

// Flattens a product's variants JSONB ({ color: { size: qty } }) into a
// flat list of low/out-of-stock rows the dashboard can show directly,
// instead of making the admin open each product to notice.
function findLowStock(products) {
  const rows = []
  products.forEach(p => {
    const variants = p.variants || {}
    Object.entries(variants).forEach(([color, sizes]) => {
      Object.entries(sizes || {}).forEach(([size, qty]) => {
        const n = Number(qty)
        if (Number.isFinite(n) && n <= LOW_STOCK_THRESHOLD) {
          rows.push({ productId: p.id, name: p.name, slug: p.slug, color, size, qty: n })
        }
      })
    })
  })
  return rows.sort((a, b) => a.qty - b.qty)
}

export default function AdminDashboard() {
  const [stats, setStats] = useState(null)
  const [lowStock, setLowStock] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  async function load() {
    setLoading(true)
    setError(null)
    const [productsRes, ordersRes, visitsRes] = await Promise.all([
      supabase.from('products').select('id, slug, name, price, variants', { count: 'exact' }),
      supabase.from('orders').select('id, total, status', { count: 'exact' }),
      supabase.from('site_visits').select('id', { count: 'exact', head: true })
    ])
    if (productsRes.error || ordersRes.error) {
      setError((productsRes.error || ordersRes.error).message)
      setLoading(false)
      return
    }
    const orders = ordersRes.data || []
    // Cancelled orders never turned into real revenue — counting them
    // here would overstate income by however much got cancelled.
    const revenue = orders
      .filter(o => o.status !== 'cancelled')
      .reduce((sum, o) => sum + Number(o.total || 0), 0)
    const pending = orders.filter(o => o.status !== 'delivered' && o.status !== 'cancelled').length
    setStats({
      productCount: productsRes.count ?? productsRes.data?.length ?? 0,
      orderCount: ordersRes.count ?? orders.length,
      revenue,
      pending,
      // Visitor tracking is a nice-to-have, not core store data — if the
      // table hasn't been created yet (or the query fails for any other
      // reason) the rest of the dashboard should still work, just without
      // this one card's number.
      visitorCount: visitsRes.error ? null : (visitsRes.count ?? 0)
    })
    setLowStock(findLowStock(productsRes.data || []))
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  const outOfStock = lowStock.filter(r => r.qty === 0)
  const runningLow = lowStock.filter(r => r.qty > 0)

  return (
    <>
      <div className="admin-header-row">
        <h1>Dashboard</h1>
      </div>

      {error && (
        <div className="notice-banner warning" style={{ marginBottom: 20 }}>
          <p>Couldn't load dashboard stats: {error}</p>
          <button onClick={load}>Retry</button>
        </div>
      )}

      {loading ? (
        <p style={{ color: 'var(--muted)' }}>Loading…</p>
      ) : stats && (
        <div className="admin-stats-grid">
          <div className="admin-stat-card"><div className="num">{stats.productCount}</div><div className="label">Products</div></div>
          <div className="admin-stat-card"><div className="num">{stats.orderCount}</div><div className="label">Orders</div></div>
          <div className="admin-stat-card"><div className="num">{formatPrice(stats.revenue)}</div><div className="label">Revenue</div></div>
          <div className="admin-stat-card"><div className="num">{stats.pending}</div><div className="label">Pending Orders</div></div>
          <div className="admin-stat-card"><div className="num">{stats.visitorCount ?? '—'}</div><div className="label">Visitors</div></div>
        </div>
      )}

      <div style={{ display: 'flex', gap: 14, marginBottom: 32 }}>
        <Link to="/admin/products/new" className="btn btn-primary">Add a Product</Link>
        <Link to="/admin/orders" className="btn btn-outline">View Orders</Link>
      </div>

      {!loading && lowStock.length > 0 && (
        <div className="stats-panel">
          <h2>Stock Running Low</h2>
          <div className="admin-table-scroll">
            <table className="admin-table">
              <thead><tr><th>Product</th><th>Color</th><th>Size</th><th>Left</th><th></th></tr></thead>
              <tbody>
                {outOfStock.map((r, i) => (
                  <tr key={`out-${i}`}>
                    <td>{r.name}</td>
                    <td>{r.color}</td>
                    <td>{r.size}</td>
                    <td><span className="stats-status-pill cancelled">Out of stock</span></td>
                    <td><Link className="btn-line" style={{ fontSize: 11 }} to={`/admin/products/${r.productId}`}>Edit</Link></td>
                  </tr>
                ))}
                {runningLow.map((r, i) => (
                  <tr key={`low-${i}`}>
                    <td>{r.name}</td>
                    <td>{r.color}</td>
                    <td>{r.size}</td>
                    <td><span className="stats-status-pill shipped">{r.qty} left</span></td>
                    <td><Link className="btn-line" style={{ fontSize: 11 }} to={`/admin/products/${r.productId}`}>Edit</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  )
}
