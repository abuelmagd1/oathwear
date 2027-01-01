import { Link } from 'react-router-dom'
import BackButton from '../components/BackButton'
import { useState } from 'react'
import { FAQS } from '../data/products'
import { AccordionItem } from '../components/Accordion'
import Reveal from '../components/Reveal'
import EditableText from '../components/EditableText'

const CATS = ['All', ...Array.from(new Set(FAQS.map(f => f.cat)))]

export default function FAQ() {
  const [cat, setCat] = useState('All')
  const list = cat === 'All' ? FAQS : FAQS.filter(f => f.cat === cat)

  return (
    <>
      <div className="page-header">
        <div className="wrap">
          <BackButton fallback="/" />
          <div className="breadcrumb"><Link to="/">Home</Link> / <span>FAQ</span></div>
          <h1><EditableText id="faq_header_title" fallback="Frequently Asked" /></h1>
          <p><EditableText id="faq_header_sub" fallback="Sizing, fabric, care, shipping, and everything in between." /></p>
        </div>
      </div>
      <div className="wrap section">
        <div className="faq-cats">
          {CATS.map(c => (
            <button key={c} className={cat === c ? 'active' : ''} aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>
          ))}
        </div>
        <Reveal className="faq-wrap">
          {list.map(f => <AccordionItem key={f.q} q={f.q} a={f.a} />)}
        </Reveal>
      </div>
    </>
  )
}

