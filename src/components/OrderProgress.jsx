// The order lifecycle has exactly these four forward statuses (matching
// the STATUSES list in AdminOrders.jsx) plus a separate terminal
// "cancelled" state, which is shown as a banner instead of a step on the
// track — a cancelled order was never going to reach "Delivered", so
// lighting up steps toward it would be misleading.
const STEPS = [
  { key: 'confirmed', label: 'Order Confirmed' },
  { key: 'processing', label: 'Processing' },
  { key: 'shipped', label: 'Shipped' },
  { key: 'delivered', label: 'Delivered' }
]

// One plain sentence for each stage, so a customer never has to guess what
// a status word actually means for them.
const STATUS_NOTES = {
  confirmed: "We've received your order and will start preparing it soon.",
  processing: "We're preparing your order now.",
  shipped: 'Your order is on its way to you.',
  delivered: 'Delivered — we hope you love it!'
}

export default function OrderProgress({ status }) {
  if (status === 'cancelled') {
    return (
      <div className="notice-banner warning" style={{ margin: '40px 0' }}>
        <p>This order was cancelled.</p>
      </div>
    )
  }

  const currentIndex = Math.max(0, STEPS.findIndex(s => s.key === status))

  return (
    <>
    <div style={{ display: 'flex', justifyContent: 'space-between', margin: '50px 0 10px', position: 'relative' }}>
      <div style={{ position: 'absolute', top: 6, left: 0, right: 0, height: 1, background: 'var(--border)', zIndex: 0 }} />
      {STEPS.map((s, i) => (
        <div key={s.key} style={{ position: 'relative', zIndex: 1, textAlign: 'center', flex: 1 }}>
          <div style={{
            width: 13, height: 13, borderRadius: '50%', margin: '0 auto 10px',
            background: i <= currentIndex ? 'var(--accent-strong)' : 'var(--bg)',
            border: `1px solid ${i <= currentIndex ? 'var(--accent-strong)' : 'var(--border)'}`
          }} />
          <span style={{ fontFamily: 'var(--mono)', fontSize: 9.5, color: i <= currentIndex ? 'var(--foreground)' : 'var(--muted)', letterSpacing: '.03em' }}>{s.label}</span>
        </div>
      ))}
    </div>
    <p style={{ textAlign: 'center', fontSize: 13.5, color: 'var(--muted)', margin: '14px 0 0' }} aria-live="polite">
      {STATUS_NOTES[STEPS[currentIndex].key]}
    </p>
    </>
  )
}
