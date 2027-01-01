import { NavLink, Outlet, Link } from 'react-router-dom'
import { ArrowIcon } from '../components/Icons'
import AdminNotificationBell from '../components/AdminNotificationBell'

export default function AdminLayout() {
  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <Link to="/" className="admin-back-to-store">
          <ArrowIcon style={{ transform: 'rotate(180deg)' }} /> Back to Store
        </Link>
        <NavLink to="/admin" end>Dashboard</NavLink>
        <NavLink to="/admin/products">Products</NavLink>
        <NavLink to="/admin/orders">Orders</NavLink>
        <NavLink to="/admin/bulk-orders">Bulk Orders</NavLink>
        <NavLink to="/admin/restock-requests">Restock Requests</NavLink>
        <NavLink to="/admin/recompress-images">Recompress Photos</NavLink>
        <NavLink to="/admin/statistics">Statistics</NavLink>
        <NavLink to="/admin/marketing">Marketing</NavLink>
        <NavLink to="/admin/coupons">Coupons</NavLink>
        <NavLink to="/admin/offers">Offers</NavLink>
        <NavLink to="/admin/shipping">Shipping</NavLink>
        <NavLink to="/admin/content">Site Content</NavLink>
        <NavLink to="/admin/reviews">Reviews</NavLink>
        <NavLink to="/admin/notifications">Notifications</NavLink>
      </aside>
      <div className="admin-main">
        <div className="admin-topbar">
          <AdminNotificationBell />
        </div>
        <Outlet />
      </div>
    </div>
  )
}
