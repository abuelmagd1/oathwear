import { Link } from 'react-router-dom'
import BackButton from '../components/BackButton'
import Reveal from '../components/Reveal'
import EditableText from '../components/EditableText'

const SECTIONS = [
  { key: 'shipping', title: 'Shipping', body: 'Standard orders ship within 1–2 business days. Delivery timeframes vary by destination and carrier. Delivery price depends on your governorate and is shown at checkout before you place your order.' },
  { key: 'tracking', title: 'Order Tracking', body: 'A tracking link is emailed once your order ships. You can also view order status from your account under Orders.' },
  { key: 'returns', title: 'Returns', body: 'Unworn items with tags attached can be returned within 30 days of delivery for a full refund to the original payment method.' },
  { key: 'exchanges', title: 'Exchanges', body: 'Need a different size? Exchanges are free — start a return and we\'ll ship the replacement once the original is received.' },
  { key: 'damaged', title: 'Damaged or Incorrect Items', body: 'If an item arrives damaged or incorrect, contact us within 7 days of delivery and we\'ll make it right at no cost to you.' }
]

export default function ShippingReturns() {
  return (
    <>
      <div className="page-header">
        <div className="wrap">
          <BackButton fallback="/" />
          <div className="breadcrumb"><Link to="/">Home</Link> / <span>Shipping &amp; Returns</span></div>
          <h1><EditableText id="shipping_header_title" fallback="Shipping &amp; Returns" /></h1>
          <p><EditableText id="shipping_header_sub" fallback="The essentials — full policy details are configurable per business requirements." /></p>
        </div>
      </div>
      <div className="wrap section" style={{ maxWidth: 720 }}>
        {SECTIONS.map((s, i) => (
          <Reveal key={s.key} delay={i * 0.05} style={{ marginBottom: 44 }}>
            <h3 style={{ fontFamily: 'var(--display)', fontSize: 22, fontWeight: 500, color: 'var(--foreground)', marginBottom: 12 }}>
              <EditableText id={`shipping_${s.key}_title`} fallback={s.title} />
            </h3>
            <p style={{ color: 'var(--muted)', lineHeight: 1.7, fontSize: 14.5 }}>
              <EditableText id={`shipping_${s.key}_body`} fallback={s.body} multiline />
            </p>
          </Reveal>
        ))}
      </div>
    </>
  )
}
