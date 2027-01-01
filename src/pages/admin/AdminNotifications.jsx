import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useUI } from '../../context/UIContext'
import { supabase } from '../../lib/supabaseClient'
import { ensurePushSubscription, getCurrentEndpoint, setPushOptOut } from '../../lib/push'
import '../../styles/admin-notifications-hours.css'

// A raw user-agent string is unreadable clutter in a device list — pull
// out just enough to tell devices apart (browser + OS).
function shortDeviceLabel(ua = '') {
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : 'Device'
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser'
  return `${browser} on ${os}`
}

function formatDate(dateStr) {
  return new Date(dateStr).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

function timeAgo(dateStr) {
  const mins = Math.max(0, Math.floor((Date.now() - new Date(dateStr).getTime()) / 60000))
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

// Postgres returns time columns as "HH:MM:SS" — the <input type="time">
// and the summary line only want "HH:MM".
const hhmm = t => (t || '').slice(0, 5)

function hoursSummary(d) {
  if (!d.schedule_enabled) return 'Receives alerts: all day'
  return `Receives alerts: ${hhmm(d.receive_from) || '09:00'} → ${hhmm(d.receive_until) || '23:00'}`
}

// One row in the Devices list, with its own "receive hours" editor.
function DeviceItem({ device, isCurrent, onRemove, onPatched }) {
  const { showToast } = useUI()
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [enabled, setEnabled] = useState(!!device.schedule_enabled)
  const [from, setFrom] = useState(hhmm(device.receive_from) || '09:00')
  const [until, setUntil] = useState(hhmm(device.receive_until) || '23:00')

  async function save() {
    setSaving(true)
    const patch = { schedule_enabled: enabled, receive_from: from, receive_until: until }
    const { error } = await supabase.from('push_subscriptions').update(patch).eq('id', device.id)
    setSaving(false)
    if (error) {
      console.error('[OATHWEAR] saving receive hours failed:', error)
      showToast("Couldn't save the hours — run the notification_schedule.sql migration first")
      return
    }
    onPatched(device.id, patch)
    setEditing(false)
    showToast('Receive hours saved')
  }

  return (
    <div className="admin-notif-device-item">
      <div className="admin-notif-device-row">
        <div>
          <b>
            {shortDeviceLabel(device.device_label)}
            {isCurrent && <em className="admin-notif-this-device">this device</em>}
          </b>
          <span>Enabled {formatDate(device.created_at)}</span>
          <span>{hoursSummary(device)}</span>
        </div>
        <div className="admin-notif-device-actions">
          <button onClick={() => setEditing(e => !e)} className="btn-line">{editing ? 'Close' : 'Receive hours'}</button>
          <button onClick={() => onRemove(device.id, device.endpoint)} className="btn-line danger">Remove</button>
        </div>
      </div>

      {editing && (
        <div className="admin-notif-hours-editor">
          <label className="admin-notif-unread-toggle">
            <input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} />
            Only send alerts to this device during these hours
          </label>
          <div className="admin-notif-hours-inputs" style={{ opacity: enabled ? 1 : 0.45 }}>
            <label>From <input type="time" value={from} onChange={e => setFrom(e.target.value)} disabled={!enabled} /></label>
            <label>Until <input type="time" value={until} onChange={e => setUntil(e.target.value)} disabled={!enabled} /></label>
          </div>
          <p className="admin-notif-section-hint" style={{ marginBottom: 12 }}>
            Overnight ranges work too (e.g. 20:00 → 06:00). Alerts outside the hours are not pushed to
            this device, but they still appear in History below and in the bell menu.
          </p>
          <button onClick={save} disabled={saving} className="btn-line">{saving ? 'Saving…' : 'Save hours'}</button>
        </div>
      )}
    </div>
  )
}

// One page for everything notification-related: whether push is on for
// *this* browser, every device that's ever enabled it (with the ability
// to remove one and set its receive hours), and the full history log.
export default function AdminNotifications() {
  const { user } = useAuth()
  const { showToast } = useUI()
  const navigate = useNavigate()

  const [pushStatus, setPushStatus] = useState('checking')
  const [busy, setBusy] = useState(false)
  const [testSent, setTestSent] = useState(false)
  const [currentEndpoint, setCurrentEndpoint] = useState(null)

  const [devices, setDevices] = useState(null) // null = not loaded yet

  const [history, setHistory] = useState(null) // null = not loaded yet
  const [unreadOnly, setUnreadOnly] = useState(false)

  async function loadDevices() {
    const { data } = await supabase.from('push_subscriptions').select('*').order('created_at', { ascending: false })
    setDevices(data || [])
    setCurrentEndpoint(await getCurrentEndpoint())
  }

  async function loadHistory() {
    const { data, error } = await supabase
      .from('admin_notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50)
    if (!error) setHistory(data || [])
  }

  useEffect(() => {
    if (!user) return
    // Restores the browser subscription silently if it was lost but the
    // permission is still granted (no prompt, no button press), then loads
    // the device list so a freshly restored device shows up in it.
    ensurePushSubscription(user.id)
      .then(setPushStatus)
      .catch(err => {
        console.error('[OATHWEAR] push status check failed:', err)
        setPushStatus('off')
      })
      .finally(loadDevices)
  }, [user?.id])

  useEffect(() => {
    loadHistory()
    // Live updates while this page is open — a new event lands in the
    // history list the moment it actually happens, no manual refresh.
    const channel = supabase
      .channel('admin_notifications_page_live')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'admin_notifications' }, payload => {
        setHistory(prev => (prev ? [payload.new, ...prev].slice(0, 50) : prev))
      })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [])

  async function removeDevice(id, endpoint) {
    // If this happens to be the current browser's own subscription,
    // actually unsubscribe it too — otherwise the browser would still
    // think it's subscribed while the server-side record is gone.
    try {
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.getSubscription()
      if (sub?.endpoint === endpoint) {
        setPushOptOut(true)
        await sub.unsubscribe()
        setPushStatus('off')
      }
    } catch { /* best-effort — the row still gets deleted either way */ }
    await supabase.from('push_subscriptions').delete().eq('id', id)
    setDevices(prev => prev.filter(d => d.id !== id))
    showToast('Device removed')
  }

  function patchDevice(id, patch) {
    setDevices(prev => prev.map(d => (d.id === id ? { ...d, ...patch } : d)))
  }

  async function sendTest() {
    setBusy(true)
    try {
      const { error } = await supabase.rpc('send_test_notification')
      if (error) throw error
      setTestSent(true)
      setTimeout(() => setTestSent(false), 4000)
    } catch (err) {
      console.error('[OATHWEAR] test notification failed:', err)
      showToast("Couldn't send test notification")
    } finally {
      setBusy(false)
    }
  }

  async function enable() {
    setBusy(true)
    try {
      const status = await ensurePushSubscription(user.id, { allowPrompt: true })
      setPushStatus(status)
      if (status === 'on') {
        loadDevices()
        showToast('Notifications enabled on this device')
      }
    } catch (err) {
      console.error('[OATHWEAR] push subscribe failed:', err)
      setPushStatus('off')
      showToast("Couldn't enable notifications")
    } finally {
      setBusy(false)
    }
  }

  async function disable() {
    setBusy(true)
    try {
      // Remember this was intentional so the automatic re-subscribe on
      // the next visit doesn't switch it back on.
      setPushOptOut(true)
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.getSubscription()
      if (sub) {
        await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
        await sub.unsubscribe()
      }
      setPushStatus('off')
      loadDevices()
      showToast('Notifications turned off on this device')
    } finally {
      setBusy(false)
    }
  }

  const unreadCount = (history || []).filter(n => !n.read).length

  async function markAllRead() {
    setHistory(prev => (prev ? prev.map(n => ({ ...n, read: true })) : prev))
    await supabase.from('admin_notifications').update({ read: true }).eq('read', false)
  }

  async function openNotification(n) {
    if (!n.read) {
      setHistory(prev => prev.map(x => (x.id === n.id ? { ...x, read: true } : x)))
      await supabase.from('admin_notifications').update({ read: true }).eq('id', n.id)
    }
    navigate(n.url || '/admin')
  }

  const visibleHistory = unreadOnly ? (history || []).filter(n => !n.read) : history

  return (
    <>
      <div className="admin-header-row">
        <h1>Notifications</h1>
      </div>
      <p style={{ color: 'var(--muted)', fontSize: 13.5, maxWidth: 620, marginBottom: 36 }}>
        Everything to do with admin alerts in one place — turn push notifications on for this device,
        choose the hours each device receives them, remove devices, and browse the full history of what's been sent.
      </p>

      <section className="admin-notif-page-section">
        <h2>This device</h2>
        {pushStatus === 'checking' && <p className="admin-push-denied">Checking…</p>}
        {pushStatus === 'unsupported' && (
          <p className="admin-push-denied">
            Push notifications aren't supported in this browser. Try Chrome or Edge on desktop or Android —
            Safari on iPhone only supports this for a site added to the Home Screen.
          </p>
        )}
        {pushStatus === 'denied' && (
          <p className="admin-push-denied">
            Notifications are blocked for this site in your browser settings — enable them there, then reload this page.
          </p>
        )}
        {(pushStatus === 'on' || pushStatus === 'off') && (
          <div className="admin-notif-device-status">
            <button
              onClick={pushStatus === 'on' ? disable : enable}
              disabled={busy}
              className={`admin-push-btn ${pushStatus === 'on' ? 'on' : ''}`}
            >
              {pushStatus === 'on' ? '🔔 Notifications on — tap to turn off' : busy ? 'Enabling…' : '🔕 Get notified of new orders'}
            </button>
            {pushStatus === 'on' && (
              <button onClick={sendTest} disabled={busy} className="btn-line">
                {testSent ? 'Sent ✓ check your notifications' : 'Send test notification'}
              </button>
            )}
          </div>
        )}
      </section>

      <section className="admin-notif-page-section">
        <h2>Devices</h2>
        <p className="admin-notif-section-hint">
          Every device that's enabled push notifications. Tap "Receive hours" to choose when a device gets
          alerts, or remove one to stop sending to it — useful if you switched phones or someone left the team.
        </p>
        {devices === null ? (
          <p className="admin-push-denied">Loading…</p>
        ) : devices.length === 0 ? (
          <p className="admin-push-denied">No devices enabled yet.</p>
        ) : (
          <div className="admin-notif-devices-list">
            {devices.map(d => (
              <DeviceItem
                key={d.id}
                device={d}
                isCurrent={!!currentEndpoint && d.endpoint === currentEndpoint}
                onRemove={removeDevice}
                onPatched={patchDevice}
              />
            ))}
          </div>
        )}
      </section>

      <section className="admin-notif-page-section">
        <div className="admin-notif-history-head">
          <h2>History</h2>
          <div className="admin-notif-history-controls">
            <label className="admin-notif-unread-toggle">
              <input type="checkbox" checked={unreadOnly} onChange={e => setUnreadOnly(e.target.checked)} />
              Unread only
            </label>
            {unreadCount > 0 && <button className="btn-line" onClick={markAllRead}>Mark all read</button>}
          </div>
        </div>
        {history === null ? (
          <p className="admin-push-denied">Loading…</p>
        ) : visibleHistory.length === 0 ? (
          <p className="admin-push-denied">
            {unreadOnly ? 'No unread notifications.' : "Nothing yet — new orders, reviews, and alerts will show up here."}
          </p>
        ) : (
          <div className="admin-notif-history-list">
            {visibleHistory.map(n => (
              <button
                key={n.id}
                className={`admin-notif-history-item ${n.read ? '' : 'unread'}`}
                onClick={() => openNotification(n)}
              >
                <div className="admin-notif-item-top">
                  <b>{n.title}</b>
                  <span>{timeAgo(n.created_at)}</span>
                </div>
                <p>{n.body}</p>
              </button>
            ))}
          </div>
        )}
      </section>
    </>
  )
}
