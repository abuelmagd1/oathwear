import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useFocusTrap } from '../hooks/useFocusTrap'

// This exists so a notification is never truly "gone" — a push can be
// swiped away, missed while the phone was on silent, or simply arrive on
// a device that isn't the one you're looking at right now. Every event
// that calls log_and_notify() server-side lands here too, so opening
// this panel is always a reliable way to see the real, complete list,
// independent of whether any single push actually made it to a screen.
export default function AdminNotificationBell() {
  const [items, setItems] = useState([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()
  const panelRef = useFocusTrap(open)
  const wrapRef = useRef(null)

  async function load() {
    const { data, error } = await supabase
      .from('admin_notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(30)
    if (!error) setItems(data || [])
    setLoading(false)
  }

  useEffect(() => {
    load()
    // Live updates while this tab is open — a new row shows up in the
    // panel and bumps the unread badge without waiting for a manual
    // refresh, the same moment the underlying event actually happened.
    const channel = supabase
      .channel('admin_notifications_live')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'admin_notifications' }, payload => {
        setItems(prev => [payload.new, ...prev].slice(0, 30))
      })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [])

  // Click-outside-to-close, same pattern every other dropdown/menu on
  // the site uses.
  useEffect(() => {
    if (!open) return
    function onClick(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [open])

  const unreadCount = items.filter(n => !n.read).length

  async function markAllRead() {
    setItems(prev => prev.map(n => ({ ...n, read: true })))
    await supabase.from('admin_notifications').update({ read: true }).eq('read', false)
  }

  async function openNotification(n) {
    setOpen(false)
    if (!n.read) {
      setItems(prev => prev.map(x => x.id === n.id ? { ...x, read: true } : x))
      await supabase.from('admin_notifications').update({ read: true }).eq('id', n.id)
    }
    navigate(n.url || '/admin')
  }

  function timeAgo(dateStr) {
    const mins = Math.max(0, Math.floor((Date.now() - new Date(dateStr).getTime()) / 60000))
    if (mins < 1) return 'just now'
    if (mins < 60) return `${mins}m ago`
    const hours = Math.floor(mins / 60)
    if (hours < 24) return `${hours}h ago`
    return `${Math.floor(hours / 24)}d ago`
  }

  return (
    <div className="admin-notif-bell-wrap" ref={wrapRef}>
      <button
        className="admin-notif-bell"
        onClick={() => setOpen(o => !o)}
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={open}
      >
        🔔
        {unreadCount > 0 && <span className="admin-notif-badge">{unreadCount > 9 ? '9+' : unreadCount}</span>}
      </button>

      {open && (
        <div className="admin-notif-panel" role="dialog" aria-label="Notifications" ref={panelRef}>
          <div className="admin-notif-panel-head">
            <b>Notifications</b>
            {unreadCount > 0 && <button onClick={markAllRead}>Mark all read</button>}
          </div>
          <div className="admin-notif-list">
            {loading ? (
              <p className="admin-notif-empty">Loading…</p>
            ) : items.length === 0 ? (
              <p className="admin-notif-empty">Nothing yet — new orders, reviews, and alerts will show up here.</p>
            ) : (
              items.map(n => (
                <button key={n.id} className={`admin-notif-item ${n.read ? '' : 'unread'}`} onClick={() => openNotification(n)}>
                  <div className="admin-notif-item-top">
                    <b>{n.title}</b>
                    <span>{timeAgo(n.created_at)}</span>
                  </div>
                  <p>{n.body}</p>
                </button>
              ))
            )}
          </div>
          <button
            className="admin-notif-panel-foot"
            onClick={() => { setOpen(false); navigate('/admin/notifications') }}
          >
            Manage notifications →
          </button>
        </div>
      )}
    </div>
  )
}