import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { useUI } from '../../context/UIContext'

const STATUSES = ['new', 'quoted', 'won', 'lost']

function whatsAppLink(phone, name) {
  const digits = phone.replace(/\D/g, '')
  if (!digits) return null
  const international =
    digits.startsWith('20') && digits.length === 12 ? digits
    : digits.startsWith('0') && digits.length === 11 ? `20${digits.slice(1)}`
    : digits.replace(/^00/, '')
  const text = encodeURIComponent(`Hi ${name}, following up on your bulk order request.`)
  return `https://wa.me/${international}?text=${text}`
}

export default function AdminBulkOrders() {
  const { showToast } = useUI()
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [updatingId, setUpdatingId] = useState(null)

  async function load() {
    setLoading(true)
    setError(null)
    const { data, error: fetchError } = await supabase
      .from('bulk_order_requests')
      .select('*')
      .order('created_at', { ascending: false })
    if (fetchError) setError(fetchError.message)
    else setRequests(data)
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  async function handleStatusChange(id, status) {
    setUpdatingId(id)
    const { error: updateError } = await supabase
      .from('bulk_order_requests')
      .update({ status })
      .eq('id', id)
    setUpdatingId(null)
    if (updateError) {
      showToast(`Couldn't update this request: ${updateError.message}`)
      return
    }
    setRequests(prev => prev.map(r => r.id === id ? { ...r, status } : r))
    showToast('Status updated')
  }

  return (
    <>
      <div className="admin-header-row">
        <h1>Bulk Orders</h1>
      </div>
      <p style={{ color: 'var(--muted)', fontSize: 13.5, marginTop: -16, marginBottom: 28 }}>
        Requests from the Bulk & Clinic Pricing form. Each one also opened WhatsApp for the
        customer directly — this is just so a quote-in-progress can't quietly fall through the cracks.
      </p>

      {error && (
        <div className="notice-banner warning" style={{ marginBottom: 20 }}>
          <p>Couldn't load bulk order requests: {error}</p>
          <button onClick={load}>Retry</button>
        </div>
      )}

      {loading ? (
        <p style={{ color: 'var(--muted)' }}>Loading…</p>
      ) : requests.length === 0 ? (
        <p style={{ color: 'var(--muted)' }}>No bulk order requests yet.</p>
      ) : (
        <div className="admin-table-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Organization</th>
                <th>Phone</th>
                <th>Quantity</th>
                <th>Details</th>
                <th>Requested</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {requests.map(r => {
                const link = whatsAppLink(r.phone, r.name)
                return (
                  <tr key={r.id}>
                    <td>{r.name}</td>
                    <td style={{ color: 'var(--muted)' }}>{r.organization || '—'}</td>
                    <td className="mono">{r.phone}</td>
                    <td>{r.quantity}</td>
                    <td style={{ maxWidth: 220, color: 'var(--muted)' }}>{r.details || '—'}</td>
                    <td style={{ color: 'var(--muted)' }}>{new Date(r.created_at).toLocaleDateString()}</td>
                    <td>
                      <select
                        className="status-select"
                        value={r.status}
                        disabled={updatingId === r.id}
                        onChange={e => handleStatusChange(r.id, e.target.value)}
                      >
                        {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </td>
                    <td>
                      {link && (
                        <a className="btn-line" style={{ fontSize: 11.5, padding: '6px 12px' }} href={link} target="_blank" rel="noopener noreferrer">
                          WhatsApp
                        </a>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}