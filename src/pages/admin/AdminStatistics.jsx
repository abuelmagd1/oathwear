import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { useUI } from '../../context/UIContext'
import { formatPrice } from '../../lib/currency'
import { exportToCSV } from '../../lib/exportCsv'
import { summarizeFinances, summarizeCustomerLoyalty, pctChange } from '../../lib/statsUtils'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import { CloseIcon } from '../../components/Icons'
import AnimatedNumber from '../../components/AnimatedNumber'

const PERIOD_OPTIONS = [
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'Last 7 Days' },
  { key: 'month', label: 'This Month' },
  { key: 'custom', label: 'Custom Range' }
]

const EXPENSE_CATEGORIES = ['Rent', 'Utilities', 'Salaries', 'Shipping & Delivery', 'Marketing', 'Packaging & Supplies', 'Other']

function getRange(periodType, customStart, customEnd) {
  const now = new Date()
  let start, end
  if (periodType === 'today') {
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    end = new Date(start)
    end.setDate(end.getDate() + 1)
  } else if (periodType === 'week') {
    end = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    end.setDate(end.getDate() + 1)
    start = new Date(end)
    start.setDate(start.getDate() - 7)
  } else if (periodType === 'month') {
    start = new Date(now.getFullYear(), now.getMonth(), 1)
    end = new Date(now.getFullYear(), now.getMonth() + 1, 1)
  } else {
    start = customStart ? parseLocalDate(customStart) : new Date(now.getFullYear(), now.getMonth(), 1)
    end = customEnd ? addDays(parseLocalDate(customEnd), 1) : now
  }
  // "This month" (and "today"/"week", whose end is always the moment right
  // after now anyway) can extend past the current moment — capping the
  // current period's end at `now` means the previous-period comparison
  // below measures the same elapsed duration on both sides (e.g. "first 23
  // days of August" vs "first 23 days of July"), instead of comparing a
  // partial current period against a complete previous one, which would
  // make the current period look artificially worse. Custom ranges are
  // left alone — an explicit end date is the admin's own choice.
  if (periodType !== 'custom' && end > now) end = now
  return { start, end }
}

function parseLocalDate(dateOnlyStr) {
  // `new Date('2026-08-23')` parses as UTC midnight, which can land on
  // the *previous* local day in timezones ahead of UTC (like Egypt) —
  // e.g. right after local midnight it would still read as "yesterday".
  // Parsing the parts by hand and building a local Date avoids that.
  const [y, m, d] = dateOnlyStr.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function addDays(date, n) {
  const d = new Date(date)
  d.setDate(d.getDate() + n)
  return d
}

function getPreviousRange(start, end) {
  const duration = end.getTime() - start.getTime()
  return { start: new Date(start.getTime() - duration), end: new Date(start) }
}

function formatRangeLabel(start, end) {
  const opts = { day: '2-digit', month: '2-digit', year: 'numeric' }
  const endDisplay = new Date(end.getTime() - 1)
  return `${start.toLocaleDateString('en-GB', opts)} — ${endDisplay.toLocaleDateString('en-GB', opts)}`
}

function inRange(dateStr, s, e) {
  const d = new Date(dateStr)
  return d >= s && d < e
}

// Same as inRange, but for plain "YYYY-MM-DD" values like expense_date —
// see the comment on parseLocalDate for why these can't use `new Date()`
// directly.
function inRangeDateOnly(dateOnlyStr, s, e) {
  const d = parseLocalDate(dateOnlyStr)
  return d >= s && d < e
}

function DeltaBadge({ value }) {
  if (value === 0) {
    return <span className="delta-badge flat">= 0%</span>
  }
  const up = value > 0
  return <span className={`delta-badge ${up ? 'up' : 'down'}`}>{up ? '▲' : '▼'} {Math.abs(value)}%</span>
}

export default function AdminStatistics() {
  const { showToast } = useUI()
  const [periodType, setPeriodType] = useState('month')
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')
  const [allOrders, setAllOrders] = useState([])
  const [allExpenses, setAllExpenses] = useState([])
  const [allVisits, setAllVisits] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [orderSearch, setOrderSearch] = useState('')
  const [showAllRanked, setShowAllRanked] = useState(false)

  const [editExpense, setEditExpense] = useState(null)
  const [savingExpense, setSavingExpense] = useState(false)
  const [deleteExpenseConfirm, setDeleteExpenseConfirm] = useState(null)
  const expenseModalRef = useFocusTrap(!!editExpense)
  const deleteModalRef = useFocusTrap(!!deleteExpenseConfirm)

  useEffect(() => {
    if (!editExpense && !deleteExpenseConfirm) return
    function onKeyDown(e) {
      if (e.key !== 'Escape') return
      if (deleteExpenseConfirm) setDeleteExpenseConfirm(null)
      else if (editExpense && !savingExpense) setEditExpense(null)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [editExpense, deleteExpenseConfirm, savingExpense])

  async function fetchAll() {
    setLoading(true)
    setLoadError(null)
    const [ordersRes, expensesRes, visitsRes] = await Promise.all([
      supabase.from('orders').select('*').order('created_at', { ascending: false }),
      supabase.from('expenses').select('*').order('expense_date', { ascending: false }),
      supabase.from('site_visits').select('id, created_at').order('created_at', { ascending: false })
    ])
    if (ordersRes.error) {
      setLoadError(ordersRes.error.message)
      setLoading(false)
      return
    }
    if (expensesRes.error) {
      showToast(`Couldn't load expenses: ${expensesRes.error.message}`)
    }
    // Visitor tracking is a bonus metric on top of the core financial
    // report — a failure here (e.g. the table not created yet) shouldn't
    // block the rest of the page, just leave the Visitors card blank.
    if (visitsRes.error) {
      console.error('[OATHWEAR] Failed to load visits:', visitsRes.error.message)
    }
    setAllOrders(ordersRes.data || [])
    setAllExpenses(expensesRes.data || [])
    setAllVisits(visitsRes.error ? null : (visitsRes.data || []))
    setLoading(false)
  }

  useEffect(() => { fetchAll() }, [])

  const { start, end } = getRange(periodType, customStart, customEnd)
  const { start: prevStart, end: prevEnd } = getPreviousRange(start, end)

  const currentOrders = allOrders.filter(o => inRange(o.created_at, start, end))
  const previousOrders = allOrders.filter(o => inRange(o.created_at, prevStart, prevEnd))
  const currentExpenses = allExpenses.filter(e => inRangeDateOnly(e.expense_date, start, end))
  const previousExpenses = allExpenses.filter(e => inRangeDateOnly(e.expense_date, prevStart, prevEnd))
  // allVisits is null (not just empty) when the table doesn't exist yet
  // or the query failed — that's the signal to hide the card entirely
  // instead of showing a misleading "0".
  const visitsAvailable = allVisits !== null
  const currentVisitCount = visitsAvailable ? allVisits.filter(v => inRange(v.created_at, start, end)).length : null
  const previousVisitCount = visitsAvailable ? allVisits.filter(v => inRange(v.created_at, prevStart, prevEnd)).length : null

  const stats = summarizeFinances(currentOrders, currentExpenses)
  const prevStats = summarizeFinances(previousOrders, previousExpenses)
  // All-time, independent of the selected period — see the comment on
  // summarizeCustomerLoyalty for why.
  const loyalty = summarizeCustomerLoyalty(allOrders)

  const maxProductCount = stats.rankedProducts.length > 0 ? stats.rankedProducts[0].count : 1
  const visibleRanked = showAllRanked ? stats.rankedProducts : stats.rankedProducts.slice(0, 8)

  const filteredOrders = currentOrders.filter(o => {
    const q = orderSearch.trim().toLowerCase()
    if (!q) return true
    return o.order_number?.toLowerCase().includes(q) || o.email?.toLowerCase().includes(q) || o.phone?.includes(q)
  })

  const cards = [
    { label: 'Orders', rawValue: stats.totalOrders, decimals: 0, suffix: '', delta: pctChange(stats.totalOrders, prevStats.totalOrders), icon: '📦' },
    { label: 'Unique Customers', rawValue: stats.uniqueCustomers, decimals: 0, suffix: '', delta: pctChange(stats.uniqueCustomers, prevStats.uniqueCustomers), icon: '👥' },
    { label: 'Total Revenue', rawValue: stats.totalRevenue, decimals: 2, suffix: ' EGP', delta: pctChange(stats.totalRevenue, prevStats.totalRevenue), icon: '💰' },
    { label: 'Average Order Value', rawValue: stats.avgOrderValue, decimals: 2, suffix: ' EGP', delta: null, icon: '📊' },
    ...(visitsAvailable ? [{ label: 'Visitors', rawValue: currentVisitCount, decimals: 0, suffix: '', delta: pctChange(currentVisitCount, previousVisitCount), icon: '👁️' }] : [])
  ]

  function exportOrdersReport() {
    const rows = filteredOrders.map(o => ({
      order_number: o.order_number,
      date: new Date(o.created_at).toLocaleDateString('en-GB'),
      email: o.email,
      phone: o.phone || '-',
      payment_method: o.payment_method,
      total: Number(o.total || 0).toFixed(2),
      status: o.status
    }))
    exportToCSV('oathwear_orders_report', [
      { key: 'order_number', label: 'Order #' },
      { key: 'date', label: 'Date' },
      { key: 'email', label: 'Email' },
      { key: 'phone', label: 'Phone' },
      { key: 'payment_method', label: 'Payment Method' },
      { key: 'total', label: 'Total (EGP)' },
      { key: 'status', label: 'Status' }
    ], rows)
  }

  function exportExpensesReport() {
    const rows = currentExpenses.map(e => ({
      date: new Date(e.expense_date).toLocaleDateString('en-GB'),
      category: e.category || 'Other',
      description: e.description || '-',
      amount: Number(e.amount).toFixed(2)
    }))
    exportToCSV('oathwear_expenses_report', [
      { key: 'date', label: 'Date' },
      { key: 'category', label: 'Category' },
      { key: 'description', label: 'Description' },
      { key: 'amount', label: 'Amount (EGP)' }
    ], rows)
  }

  function openAddExpense() {
    setEditExpense({ amount: '', category: EXPENSE_CATEGORIES[0], description: '', expense_date: new Date().toISOString().slice(0, 10) })
  }

  async function saveExpense() {
    const amountNum = parseFloat(editExpense.amount)
    if (!amountNum || amountNum <= 0) {
      showToast('Enter a valid amount greater than zero')
      return
    }
    setSavingExpense(true)
    const { data, error } = await supabase.from('expenses').insert([{
      amount: amountNum,
      category: editExpense.category || 'Other',
      description: editExpense.description?.trim() || null,
      expense_date: editExpense.expense_date
    }]).select().single()
    setSavingExpense(false)
    if (error) {
      showToast(`Couldn't save expense: ${error.message}`)
      return
    }
    showToast('Expense recorded')
    setEditExpense(null)
    // Update in place rather than re-fetching everything — a full
    // fetchAll() would flip the whole page back into its loading state
    // just to add one row, losing the admin's scroll position.
    setAllExpenses(prev => [data, ...prev])
  }

  async function deleteExpense() {
    if (!deleteExpenseConfirm) return
    const { error } = await supabase.from('expenses').delete().eq('id', deleteExpenseConfirm.id)
    if (error) {
      showToast(`Couldn't delete expense: ${error.message}`)
      return
    }
    showToast('Expense deleted')
    setAllExpenses(prev => prev.filter(e => e.id !== deleteExpenseConfirm.id))
    setDeleteExpenseConfirm(null)
  }

  return (
    <>
      <div className="admin-header-row">
        <h1>Statistics</h1>
        <button className="btn btn-outline" onClick={exportOrdersReport}>Export Orders CSV</button>
      </div>

      {/* Period selector */}
      <div className="stats-period-card">
        <div className="stats-period-tabs">
          {PERIOD_OPTIONS.map(opt => (
            <button
              key={opt.key}
              className={`stats-period-tab ${periodType === opt.key ? 'active' : ''}`}
              onClick={() => setPeriodType(opt.key)}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {periodType === 'custom' && (
          <div className="field-grid-2" style={{ marginTop: 16, maxWidth: 420 }}>
            <div className="field">
              <label>From</label>
              <input type="date" value={customStart} onChange={e => setCustomStart(e.target.value)} />
            </div>
            <div className="field">
              <label>To</label>
              <input type="date" value={customEnd} onChange={e => setCustomEnd(e.target.value)} />
            </div>
          </div>
        )}

        {periodType === 'custom' && (!customStart || !customEnd) && (
          <p className="stats-period-hint">Pick both dates — showing month-to-date until you do.</p>
        )}

        <p className="stats-period-label">
          Showing: <strong>{formatRangeLabel(start, end)}</strong>
          <span style={{ margin: '0 8px' }}>•</span>
          Compared to the same number of days immediately before it
        </p>
      </div>

      {loadError ? (
        <div className="notice-banner warning">
          <p>Couldn't load statistics: {loadError}</p>
          <button onClick={fetchAll}>Retry</button>
        </div>
      ) : loading ? (
        <p style={{ color: 'var(--muted)' }}>Loading…</p>
      ) : (
        <>
          {/* Summary cards */}
          <div className="stats-cards-grid">
            {cards.map((c, i) => (
              <div key={i} className="stats-card">
                <div className="stats-card-top">
                  <span className="stats-card-icon">{c.icon}</span>
                  {c.delta !== null && <DeltaBadge value={c.delta} />}
                </div>
                <p className="stats-card-value">
                  <AnimatedNumber value={c.rawValue} decimals={c.decimals} suffix={c.suffix} />
                </p>
                <p className="stats-card-label">{c.label}</p>
              </div>
            ))}
          </div>

          {/* Collected / pending / expenses / profit */}
          <div className="stats-cards-grid stats-cards-grid-4">
            <div className="stats-card">
              <div className="stats-card-icon">✅</div>
              <p className="stats-card-value good"><AnimatedNumber value={stats.collected} decimals={2} suffix=" EGP" /></p>
              <p className="stats-card-label">Collected</p>
            </div>
            <div className="stats-card">
              <div className="stats-card-icon">⏳</div>
              <p className="stats-card-value warn"><AnimatedNumber value={stats.pending} decimals={2} suffix=" EGP" /></p>
              <p className="stats-card-label">Pending (COD, not yet delivered)</p>
            </div>
            <div className="stats-card">
              <div className="stats-card-icon">🧾</div>
              <p className="stats-card-value"><AnimatedNumber value={stats.totalExpenses} decimals={2} suffix=" EGP" /></p>
              <p className="stats-card-label">Total Expenses</p>
            </div>
            <div className="stats-card">
              <div className="stats-card-icon">📈</div>
              <p className={`stats-card-value ${stats.netProfit >= 0 ? 'good' : 'bad'}`}><AnimatedNumber value={stats.netProfit} decimals={2} suffix=" EGP" /></p>
              <p className="stats-card-label">Net Profit (Collected − Expenses)</p>
            </div>
          </div>

          <div className="stats-panels-grid">
            {/* Top-selling products */}
            <div className="stats-panel stats-panel-wide">
              <h2>🏆 Top-Selling Products</h2>
              {stats.rankedProducts.length === 0 ? (
                <p className="stats-empty">No orders in this period</p>
              ) : (
                <div className="stats-ranked-list">
                  {visibleRanked.map((item, i) => (
                    <div key={item.name + i} className="stats-ranked-row">
                      <div className="stats-ranked-head">
                        <span className="stats-ranked-num">{i + 1}</span>
                        <span className="stats-ranked-name">{item.name}</span>
                        <span className="stats-ranked-meta">{item.count} sold • {formatPrice(item.revenue)}</span>
                      </div>
                      <div className="stats-ranked-bar-track">
                        <div className="stats-ranked-bar" style={{ width: `${(item.count / maxProductCount) * 100}%` }} />
                      </div>
                    </div>
                  ))}
                  {stats.rankedProducts.length > 8 && (
                    <button className="btn-line" style={{ fontSize: 11.5, marginTop: 4 }} onClick={() => setShowAllRanked(v => !v)}>
                      {showAllRanked ? 'Show less' : `Show all (${stats.rankedProducts.length})`}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Orders by payment method */}
            <div className="stats-panel">
              <h2>💳 By Payment Method</h2>
              {stats.byPaymentMethod.length === 0 ? (
                <p className="stats-empty">No orders in this period</p>
              ) : (
                <div className="stats-method-list">
                  {stats.byPaymentMethod.map(m => (
                    <div key={m.id} className="stats-method-row">
                      <span>{m.label}</span>
                      <span className="stats-method-count">{m.count} • {formatPrice(m.total)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Returning customers — all-time, not scoped to the period selector */}
          <div className="stats-panels-grid" style={{ marginTop: 1 }}>
            <div className="stats-panel stats-panel-wide">
              <h2>🔁 Returning Customers</h2>
              {loyalty.topCustomers.length === 0 ? (
                <p className="stats-empty">No repeat customers yet</p>
              ) : (
                <div className="admin-table-scroll">
                  <table className="admin-table">
                    <thead><tr><th>Customer</th><th>Orders</th><th>Lifetime Spend</th><th>Last Order</th></tr></thead>
                    <tbody>
                      {loyalty.topCustomers.slice(0, 10).map(c => (
                        <tr key={c.key}>
                          <td>{c.label}</td>
                          <td>{c.orderCount}</td>
                          <td>{formatPrice(c.lifetimeSpend)}</td>
                          <td>{new Date(c.lastOrderAt).toLocaleDateString('en-GB')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <div className="stats-panel">
              <h2>Loyalty Snapshot</h2>
              <div className="stats-method-list">
                <div className="stats-method-row"><span>Total Customers (all-time)</span><span className="stats-method-count">{loyalty.totalCustomers}</span></div>
                <div className="stats-method-row"><span>Repeat Customers</span><span className="stats-method-count">{loyalty.repeatCustomerCount}</span></div>
                <div className="stats-method-row"><span>Repeat Rate</span><span className="stats-method-count">{loyalty.repeatRate}%</span></div>
              </div>
            </div>
          </div>

          {/* Expenses */}
          <div className="stats-panel" style={{ marginTop: 20 }}>
            <div className="stats-panel-head">
              <h2>🧾 Expenses This Period <span className="stats-count-pill">{currentExpenses.length}</span></h2>
              <div style={{ display: 'flex', gap: 10 }}>
                <button className="btn-line" style={{ fontSize: 11.5 }} onClick={exportExpensesReport}>Export CSV</button>
                <button className="btn-line" style={{ fontSize: 11.5 }} onClick={openAddExpense}>+ Add Expense</button>
              </div>
            </div>

            {currentExpenses.length === 0 ? (
              <p className="stats-empty">No expenses recorded in this period</p>
            ) : (
              <div className="admin-table-scroll">
                <table className="admin-table">
                  <thead>
                    <tr><th>Date</th><th>Category</th><th>Description</th><th>Amount</th><th></th></tr>
                  </thead>
                  <tbody>
                    {currentExpenses.map(e => (
                      <tr key={e.id}>
                        <td>{new Date(e.expense_date).toLocaleDateString('en-GB')}</td>
                        <td>{e.category || 'Other'}</td>
                        <td style={{ color: 'var(--muted)' }}>{e.description || '—'}</td>
                        <td>{formatPrice(e.amount)}</td>
                        <td>
                          <button
                            style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--danger)', textDecoration: 'underline', textUnderlineOffset: 3 }}
                            onClick={() => setDeleteExpenseConfirm(e)}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Orders in period */}
          <div className="stats-panel" style={{ marginTop: 20 }}>
            <div className="stats-panel-head">
              <h2>Orders This Period <span className="stats-count-pill">{currentOrders.length}</span></h2>
              <input
                type="text"
                placeholder="Search by order #, email, or phone…"
                value={orderSearch}
                onChange={e => setOrderSearch(e.target.value)}
                className="stats-search-input"
              />
            </div>

            {filteredOrders.length === 0 ? (
              <p className="stats-empty">No matching orders</p>
            ) : (
              <div className="admin-table-scroll">
                <table className="admin-table">
                  <thead>
                    <tr><th>Order #</th><th>Date</th><th>Customer</th><th>Payment</th><th>Total</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {filteredOrders.map(o => (
                      <tr key={o.id}>
                        <td className="mono">{o.order_number}</td>
                        <td>{new Date(o.created_at).toLocaleDateString('en-GB')}</td>
                        <td>{o.email || o.phone}</td>
                        <td>{o.payment_method}</td>
                        <td>{formatPrice(o.total)}</td>
                        <td>
                          <span className={`stats-status-pill ${o.status}`}>{o.status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Add expense modal */}
      <div className={`modal-scrim ${editExpense ? 'open' : ''}`} onClick={() => !savingExpense && setEditExpense(null)} inert={editExpense ? undefined : ''}>
        {editExpense && (
          <div className="modal-panel stats-expense-modal" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Add expense" ref={expenseModalRef}>
            <button className="modal-close" onClick={() => setEditExpense(null)} aria-label="Close"><CloseIcon /></button>
            <h2 style={{ fontFamily: 'var(--display)', fontSize: 22, fontWeight: 500, marginBottom: 20 }}>Add Expense</h2>

            <div className="field">
              <label htmlFor="exp-amount">Amount (EGP) *</label>
              <input id="exp-amount" type="number" min="0" step="0.01" value={editExpense.amount}
                onChange={e => setEditExpense(prev => ({ ...prev, amount: e.target.value }))} placeholder="0.00" />
            </div>
            <div className="field">
              <label htmlFor="exp-category">Category</label>
              <select id="exp-category" value={editExpense.category} onChange={e => setEditExpense(prev => ({ ...prev, category: e.target.value }))}>
                {EXPENSE_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="exp-date">Date</label>
              <input id="exp-date" type="date" value={editExpense.expense_date}
                onChange={e => setEditExpense(prev => ({ ...prev, expense_date: e.target.value }))} />
            </div>
            <div className="field">
              <label htmlFor="exp-desc">Description (optional)</label>
              <textarea id="exp-desc" rows={2} value={editExpense.description}
                onChange={e => setEditExpense(prev => ({ ...prev, description: e.target.value }))} />
            </div>

            <div style={{ display: 'flex', gap: 12, marginTop: 8, justifyContent: 'flex-end' }}>
              <button className="btn btn-outline" disabled={savingExpense} onClick={() => setEditExpense(null)}>Cancel</button>
              <button className="btn btn-primary" disabled={savingExpense} onClick={saveExpense}>
                {savingExpense ? 'Saving…' : 'Save Expense'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Delete confirmation modal */}
      <div className={`modal-scrim ${deleteExpenseConfirm ? 'open' : ''}`} onClick={() => setDeleteExpenseConfirm(null)} inert={deleteExpenseConfirm ? undefined : ''}>
        {deleteExpenseConfirm && (
          <div className="modal-panel stats-expense-modal" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Confirm delete" ref={deleteModalRef}>
            <button className="modal-close" onClick={() => setDeleteExpenseConfirm(null)} aria-label="Close"><CloseIcon /></button>
            <h2 style={{ fontFamily: 'var(--display)', fontSize: 20, fontWeight: 500, color: 'var(--danger)', marginBottom: 12 }}>Delete this expense?</h2>
            <p style={{ color: 'var(--muted)', fontSize: 14, marginBottom: 24 }}>
              This will permanently delete the "{deleteExpenseConfirm.category}" expense of {formatPrice(deleteExpenseConfirm.amount)}. This can't be undone.
            </p>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
              <button className="btn btn-outline" onClick={() => setDeleteExpenseConfirm(null)}>Cancel</button>
              <button className="btn btn-primary" style={{ background: 'var(--danger)' }} onClick={deleteExpense}>Delete</button>
            </div>
          </div>
        )}
      </div>
    </>
  )
}
