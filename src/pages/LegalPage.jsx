import { Link } from 'react-router-dom'
import BackButton from '../components/BackButton'
import Reveal from '../components/Reveal'
import EditableText from '../components/EditableText'

export default function LegalPage({ title, slug, paragraphs }) {
  return (
    <>
      <div className="page-header">
        <div className="wrap">
          <BackButton fallback="/" />
          <div className="breadcrumb"><Link to="/">Home</Link> / <span>{title}</span></div>
          <h1><EditableText id={`legal_${slug}_title`} fallback={title} /></h1>
          <p><EditableText id={`legal_${slug}_sub`} fallback="Placeholder legal content — replace with your reviewed policy before launch." /></p>
        </div>
      </div>
      <div className="wrap section" style={{ maxWidth: 720 }}>
        {paragraphs.map((p, i) => (
          <Reveal key={i} delay={i * 0.04} as="p" style={{ color: 'var(--muted)', lineHeight: 1.75, fontSize: 14.5, marginBottom: 22 }}>
            <EditableText id={`legal_${slug}_p${i + 1}`} fallback={p} multiline />
          </Reveal>
        ))}
      </div>
    </>
  )
}

