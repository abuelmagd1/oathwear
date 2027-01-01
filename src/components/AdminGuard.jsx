import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function AdminGuard({ children }) {
  const { user, isAdmin, loading } = useAuth()
  const location = useLocation()

  if (loading) return <div className="page-loading">Loading…</div>

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />
  }

  if (!isAdmin) {
    return (
      <div className="wrap admin-denied">
        <h1>Access denied</h1>
        <p style={{ color: 'var(--muted)', marginBottom: 28 }}>
          Your account doesn't have admin access. If this is your store, grant it to yourself
          in the Supabase dashboard: Table Editor → profiles → your row → set is_admin to true.
        </p>
        <Link to="/" className="btn btn-primary">Back to Store</Link>
      </div>
    )
  }

  return children
}

