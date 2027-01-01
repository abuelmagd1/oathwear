import { paymentMethodLabel } from '../data/payment'

// Percentage change from `previous` to `current`, rounded to a whole
// number. Guards the zero-previous case (would otherwise be Infinity or
// NaN) the same way any "vs last period" comparison has to.
export function pctChange(current, previous) {
  if (!previous) return current > 0 ? 100 : 0
  return Math.round(((current - previous) / previous) * 100)
}

// Customers are identified by phone number (always collected at checkout),
// falling back to email for any order that has no phone. Email used to be the
// key, but the checkout no longer asks for one.
function normalizePhone(raw) {
  let d = String(raw || '').replace(/\D/g, '')
  if (d.startsWith('00')) d = d.slice(2)
  if (d.startsWith('20') && d.length === 12) d = '0' + d.slice(2)
  return d
}
export function customerKey(order) {
  const phone = normalizePhone(order.phone)
  if (phone) return 'p:' + phone
  const email = (order.email || '').trim().toLowerCase()
  return email ? 'e:' + email : ''
}

// A COD order's cash only actually arrives once it's delivered — before
// that it's still "pending" collection. Vodafone Cash / InstaPay are paid
// up front at checkout, so any non-cancelled order on those methods is
// treated as already collected, regardless of shipping status.
function isCollected(order) {
  if (order.status === 'cancelled') return false
  if (order.payment_method === 'cod') return order.status === 'delivered'
  return true
}
function isPendingCollection(order) {
  return order.status !== 'cancelled' && order.payment_method === 'cod' && order.status !== 'delivered'
}

export function summarizeFinances(orders, expenses) {
  const active = orders.filter(o => o.status !== 'cancelled')

  const totalRevenue = active.reduce((sum, o) => sum + (Number(o.total) || 0), 0)
  const collected = orders.filter(isCollected).reduce((sum, o) => sum + (Number(o.total) || 0), 0)
  const pending = orders.filter(isPendingCollection).reduce((sum, o) => sum + (Number(o.total) || 0), 0)
  const totalExpenses = expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0)

  const uniqueCustomers = new Set(active.map(customerKey).filter(Boolean)).size

  const productTotals = new Map()
  active.forEach(o => {
    (o.items || []).forEach(item => {
      const key = item.id || item.name
      const existing = productTotals.get(key) || { name: item.name, count: 0, revenue: 0 }
      existing.count += Number(item.qty) || 0
      existing.revenue += (Number(item.price) || 0) * (Number(item.qty) || 0)
      productTotals.set(key, existing)
    })
  })
  const rankedProducts = Array.from(productTotals.values()).sort((a, b) => b.count - a.count)

  const methodTotals = new Map()
  active.forEach(o => {
    const id = o.payment_method || 'unknown'
    const existing = methodTotals.get(id) || { id, label: paymentMethodLabel(id), count: 0, total: 0 }
    existing.count += 1
    existing.total += Number(o.total) || 0
    methodTotals.set(id, existing)
  })
  const byPaymentMethod = Array.from(methodTotals.values()).sort((a, b) => b.count - a.count)

  return {
    totalOrders: active.length,
    uniqueCustomers,
    totalRevenue,
    avgOrderValue: active.length > 0 ? totalRevenue / active.length : 0,
    collected,
    pending,
    totalExpenses,
    netProfit: collected - totalExpenses,
    rankedProducts,
    byPaymentMethod
  }
}

// Repeat-customer stats are computed against a customer's ENTIRE order
// history, not just whatever period is currently selected — a customer
// who ordered in June and again in July is still a repeat customer when
// looking at August, even though neither of those orders falls inside
// it. So this always takes the full, unfiltered order list.
export function summarizeCustomerLoyalty(allOrders) {
  const active = allOrders.filter(o => o.status !== 'cancelled')
  const byCustomer = new Map()

  active.forEach(o => {
    const key = customerKey(o)
    if (!key) return
    const existing = byCustomer.get(key) || { key, label: o.phone || o.email, orderCount: 0, lifetimeSpend: 0, lastOrderAt: o.created_at }
    existing.orderCount += 1
    existing.lifetimeSpend += Number(o.total) || 0
    if (new Date(o.created_at) > new Date(existing.lastOrderAt)) existing.lastOrderAt = o.created_at
    byCustomer.set(key, existing)
  })

  const customers = Array.from(byCustomer.values())
  const repeatCustomers = customers.filter(c => c.orderCount > 1)
  const topCustomers = [...repeatCustomers].sort((a, b) => b.orderCount - a.orderCount || b.lifetimeSpend - a.lifetimeSpend)

  return {
    totalCustomers: customers.length,
    repeatCustomerCount: repeatCustomers.length,
    repeatRate: customers.length > 0 ? Math.round((repeatCustomers.length / customers.length) * 100) : 0,
    topCustomers
  }
}
