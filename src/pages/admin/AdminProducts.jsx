import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabaseClient'
import { useProducts } from '../../context/ProductsContext'
import { useUI } from '../../context/UIContext'
import { formatPrice } from '../../lib/currency'

// Sums every color/size cell in a product's variants into one number, so
// the list can flag "out of stock" or a low count at a glance instead of
// the admin having to open each product to find out.
function totalStock(p) {
  const variants = p.variants || {}
  return Object.values(variants).reduce(
    (sum, sizes) => sum + Object.values(sizes || {}).reduce((s, q) => s + (Number(q) || 0), 0),
    0
  )
}

export default function AdminProducts() {
  const { showToast } = useUI()
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [deletingId, setDeletingId] = useState(null)
  const [pendingDelete, setPendingDelete] = useState(null)
  const { refresh: refreshStorefrontProducts } = useProducts()

  async function load() {
    setLoading(true)
    setError(null)
    const { data, error: fetchError } = await supabase.from('products').select('*').order('created_at', { ascending: false })
    if (fetchError) setError(fetchError.message)
    else setProducts(data)
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  async function confirmDelete() {
    const product = pendingDelete
    setPendingDelete(null)
    if (!product) return
    setDeletingId(product.id)
    const { error: deleteError } = await supabase.from('products').delete().eq('id', product.id)
    setDeletingId(null)
    if (deleteError) {
      // 23503 = foreign_key_violation — something still points at this
      // product (a pending restock request, most likely) and Postgres is
      // refusing the delete rather than silently orphaning that row.
      // Worth explaining in plain language instead of showing the raw
      // constraint-name error to someone who isn't going to recognize it.
      showToast(
        deleteError.code === '23503'
          ? "Can't delete — this product still has a pending restock request linked to it. Resolve or remove that first."
          : `Couldn't delete this product: ${deleteError.message}`
      )
      return
    }
    setProducts(prev => prev.filter(p => p.id !== product.id))
    refreshStorefrontProducts()
    showToast(`"${product.name}" deleted`)
  }

  return (
    <>
      <div className="admin-header-row">
        <h1>Products</h1>
        <Link to="/admin/products/new" className="btn btn-primary">Add Product</Link>
      </div>

      {error && (
        <div className="notice-banner warning" style={{ marginBottom: 20 }}>
          <p>Couldn't load products: {error}</p>
          <button onClick={load}>Retry</button>
        </div>
      )}

      {pendingDelete && (
        <div className="notice-banner error" style={{ marginBottom: 20 }}>
          <p>Delete <b>"{pendingDelete.name}"</b>? This can't be undone — existing orders keep their own copy of this product's details, but it disappears from the shop and can't be edited back.</p>
          <button onClick={confirmDelete}>Yes, delete it</button>
          <button className="notice-close" onClick={() => setPendingDelete(null)} aria-label="Keep this product">Never mind</button>
        </div>
      )}

      {loading ? (
        <p style={{ color: 'var(--muted)' }}>Loading…</p>
      ) : products.length === 0 ? (
        <p style={{ color: 'var(--muted)' }}>No products yet. <Link to="/admin/products/new" style={{ color: 'var(--accent-strong)' }}>Add your first one.</Link></p>
      ) : (
        <div className="admin-table-scroll">
        <table className="admin-table">
          <thead>
            <tr>
              <th></th>
              <th>Name</th>
              <th>Category</th>
              <th>Price</th>
              <th>Status</th>
              <th>Flags</th>
              <th>Colors</th>
              <th>Stock</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {products.map(p => (
              <tr key={p.id}>
                <td>
                  {p.image_url
                    ? <img src={p.image_url} alt={p.name} style={{ width: 40, height: 40, objectFit: 'cover', border: '1px solid var(--border)' }} />
                    : <span style={{ display: 'inline-block', width: 40, height: 40, border: '1px solid var(--border)', background: 'var(--bg-secondary)' }} />}
                </td>
                <td>{p.name}</td>
                <td>{p.category_label}</td>
                <td>
                  {formatPrice(p.price)}
                  {p.compare_at ? <span style={{ color: 'var(--muted)', textDecoration: 'line-through', marginLeft: 6 }}>{formatPrice(p.compare_at)}</span> : null}
                  {p.compare_at && Number(p.compare_at) > Number(p.price) ? (
                    <span className="admin-badge" style={{ marginLeft: 6, background: 'var(--accent-strong)', color: 'var(--bg)' }}>
                      -{Math.round((1 - Number(p.price) / Number(p.compare_at)) * 100)}%
                    </span>
                  ) : null}
                </td>
                <td>{p.badge ? <span className="admin-badge">{p.badge}</span> : <span style={{ color: 'var(--muted)' }}>—</span>}</td>
                <td>
                  {/* Both flags drive real homepage placement (Featured
                      Sets section / Best Seller badge on the storefront
                      card) — shown here read-only so managing them
                      doesn't mean opening every product just to check,
                      but changing them still goes through the full
                      product form, which is the only place that knows
                      how to send every required field to update_product. */}
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                    {p.featured && <span className="admin-badge" style={{ background: 'var(--accent-soft)', color: 'var(--accent-strong)' }}>Featured</span>}
                    {p.best_seller && <span className="admin-badge" style={{ background: '#FDF1E7', color: '#D08A6A' }}>Best Seller</span>}
                    {!p.featured && !p.best_seller && <span style={{ color: 'var(--muted)' }}>—</span>}
                  </div>
                </td>
                <td style={{ color: 'var(--muted)' }}>{(p.colors || []).join(', ')}</td>
                <td>
                  {totalStock(p) === 0
                    ? <span className="admin-badge" style={{ background: 'var(--accent-strong)', color: 'var(--bg)' }}>Out of stock</span>
                    : <span style={{ color: totalStock(p) <= 5 ? 'var(--accent-strong)' : 'var(--muted)' }}>{totalStock(p)} units</span>}
                </td>
                <td>
                  <div className="admin-actions">
                    <Link to={`/admin/products/${p.id}`}>Edit</Link>
                    <button onClick={() => setPendingDelete(p)} disabled={deletingId === p.id} className="danger">
                      {deletingId === p.id ? 'Deleting…' : 'Delete'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}
    </>
  )
}