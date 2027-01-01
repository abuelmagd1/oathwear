import { useId, useRef, useState } from 'react'

export function AccordionItem({ q, a, variant = 'faq' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const panelId = useId()

  const wrapCls = variant === 'faq' ? 'faq-item' : 'pd-acc-item'
  const qCls = variant === 'faq' ? 'faq-q' : 'pd-acc-q'
  const aCls = variant === 'faq' ? 'faq-a' : 'pd-acc-a'

  return (
    <div className={`${wrapCls} ${open ? 'open' : ''}`}>
      <button className={qCls} onClick={() => setOpen(v => !v)} aria-expanded={open} aria-controls={panelId}>
        {variant === 'faq' ? <h4>{q}</h4> : <span>{q}</span>}
        <span className="plus" />
      </button>
      <div className={aCls} id={panelId} style={{ maxHeight: open ? (ref.current?.scrollHeight || 400) + 'px' : 0 }}>
        <p ref={ref}>{a}</p>
      </div>
    </div>
  )
}
