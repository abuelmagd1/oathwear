import { Link } from 'react-router-dom'
import { useSiteContent } from '../context/SiteContentContext'
import { useImageOk } from '../hooks/useImageOk'
import BackButton from '../components/BackButton'
import EditableText from '../components/EditableText'
import Reveal from '../components/Reveal'

const SECTIONS = [
  { num: '01', title: 'The Fabric', slot: 'fabric_01', copy: "A two-way stretch weave built to move the way a full shift does — bending, reaching, and crouching without pulling at the seams or losing its shape by hour eight." },
  { num: '02', title: 'The Finish', slot: 'fabric_02', copy: 'Treated to resist pilling and wrinkles and to shrug off everyday spills with a liquid-repellent finish, so a set still looks clean at the end of the day, not just at the start of it.' },
  { num: '03', title: 'The Testing', slot: 'fabric_03', copy: "We run fabric through repeated industrial wash cycles before a colorway ever ships. If it doesn't hold its shape and color after fifty washes, it doesn't become a product." }
]

function FabricSection({ section, index, photo }) {
  const [photoOk, , markPhotoFailed] = useImageOk(photo?.url)
  const showPhoto = photo && photoOk
  return (
    <section className="story-section">
      <div className={`wrap story-grid ${showPhoto ? '' : 'text-only'} ${index % 2 === 1 ? 'reverse' : ''}`}>
        <Reveal variant={index % 2 === 1 ? 'r' : 'l'}>
          <div className="story-num">{section.num} / 03</div>
          <h2><EditableText id={`fabric_ch${section.num}_title`} fallback={section.title} /></h2>
          <p><EditableText id={`fabric_ch${section.num}_copy`} fallback={section.copy} multiline /></p>
        </Reveal>
        {showPhoto && (
          <Reveal variant="scale" className="story-visual">
            <div className="natural-photo-frame">
              <img src={photo.url} alt={section.title} onError={markPhotoFailed} />
            </div>
          </Reveal>
        )}
      </div>
    </section>
  )
}

export default function FabricPage() {
  const { getImageMeta } = useSiteContent()
  return (
    <>
      <div className="page-header">
        <div className="wrap">
          <BackButton fallback="/about" />
          <div className="breadcrumb"><Link to="/">Home</Link> / <Link to="/about">About</Link> / <span>Our Fabric</span></div>
          <h1><EditableText id="fabric_header_title" fallback="Our Fabric." /></h1>
          <p><EditableText id="fabric_header_sub" fallback="What's actually holding a set together through a twelve-hour shift, wash after wash." /></p>
        </div>
      </div>

      {SECTIONS.map((s, i) => (
        <FabricSection key={s.num} section={s} index={i} photo={getImageMeta(s.slot)} />
      ))}

      <section className="section" style={{ textAlign: 'center', borderTop: '1px solid var(--border)' }}>
        <div className="wrap">
          <h2 style={{ fontFamily: 'var(--display)', fontSize: 'clamp(24px,2.8vw,34px)', fontWeight: 500, margin: '0 0 20px' }}>
            <EditableText id="fabric_cta_title" fallback="See it on the sets." />
          </h2>
          <Link to="/shop" className="btn btn-primary">Shop All Sets</Link>
        </div>
      </section>
    </>
  )
}
