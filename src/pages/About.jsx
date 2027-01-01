import { Link } from 'react-router-dom'
import Reveal from '../components/Reveal'
import { useSiteContent } from '../context/SiteContentContext'
import BackButton from '../components/BackButton'
import { useImageOk } from '../hooks/useImageOk'
import EditableText from '../components/EditableText'

const CHAPTERS = [
  { num: '01', title: 'Why We Started', slot: 'about_01', copy: 'OATHWEAR started with a simple observation: most scrubs are designed to be sold, not worn. Thin fabric, pockets that tear by month two, a fit that looks fine in a product photo and nowhere else. We set out to build the opposite.' },
  { num: '02', title: 'The Shift', slot: 'about_02', copy: 'Twelve hours on your feet changes what a uniform needs to do. It needs to move when you move, hold gear without sagging, and still look composed at hour eleven. We design backwards from that hour, not forwards from a mood board.' },
  { num: '03', title: 'The Uniform', slot: 'about_03', copy: 'Every OATHWEAR set starts as a technical spec, not a sketch — stitch depth, stretch recovery, pocket load rating. The result is a set that reads as premium because the decisions underneath it were serious.' },
  { num: '04', title: 'The Standard', slot: 'about_04', copy: 'We test fabric through repeated industrial wash cycles before a colorway ever ships. If it doesn\'t hold shape and color after fifty washes, it doesn\'t become a product.' },
  { num: '05', title: 'The Oath', slot: 'about_05', copy: 'The name is the promise: apparel built for the people who show up for others, professionally and repeatedly, regardless of the hour. That\'s the standard every set is held to.' }
]

function StoryChapter({ chapter, index, photo, contentLoading }) {
  const [photoOk, , markPhotoFailed] = useImageOk(photo?.url)
  // Committed to two-column vs. text-only the instant a photo is known
  // to exist, rather than waiting for it to finish downloading first —
  // that wait used to mean the grid reflowed from single-column to
  // two-column mid-read, right as the photo happened to finish loading.
  // The slot is reserved from first paint now; the <img> inside it just
  // fills in the same way every other photo on the site does, with
  // nothing watching for a "fully loaded" moment to react to.
  const showPhoto = photo && photoOk
  return (
    <section className="story-section">
      <div className={`wrap story-grid ${showPhoto ? '' : 'text-only'} ${index % 2 === 1 ? 'reverse' : ''}`}>
        <Reveal variant={index % 2 === 1 ? 'r' : 'l'}>
          <div className="story-num">{chapter.num} / 05</div>
          <h2><EditableText id={`about_ch${chapter.num}_title`} fallback={chapter.title} /></h2>
          <p><EditableText id={`about_ch${chapter.num}_copy`} fallback={chapter.copy} multiline /></p>
        </Reveal>
        {showPhoto && (
          <Reveal variant="scale" className="story-visual">
            <div className="natural-photo-frame">
              <img src={photo.url} alt={chapter.title} onError={markPhotoFailed} />
            </div>
          </Reveal>
        )}
      </div>
    </section>
  )
}

export default function About() {
  const { getImageMeta, loading: contentLoading } = useSiteContent()
  return (
    <>
      <div className="page-header">
        <div className="wrap">
          <BackButton fallback="/" />
          <div className="breadcrumb"><Link to="/">Home</Link> / <span>About</span></div>
          <h1><EditableText id="about_header_title" fallback="The Oath." /></h1>
          <p><EditableText id="about_header_sub" fallback="Medical apparel built for the people who keep moving — this is why, and how." /></p>
        </div>
      </div>

      {CHAPTERS.map((c, i) => (
        <StoryChapter key={c.num} chapter={c} index={i} photo={getImageMeta(c.slot)} contentLoading={contentLoading} />
      ))}

      <section className="section" style={{ textAlign: 'center', borderTop: '1px solid var(--border)' }}>
        <div className="wrap">
          <span className="eyebrow"><EditableText id="about_wholesale_eyebrow" fallback="Wholesale" /></span>
          <h2 style={{ fontFamily: 'var(--display)', fontSize: 'clamp(24px,2.8vw,34px)', fontWeight: 500, margin: '14px 0 20px' }}>
            <EditableText id="about_wholesale_title" fallback="Outfitting a clinic or team?" />
          </h2>
          <p style={{ color: 'var(--muted)', maxWidth: 480, margin: '0 auto 28px' }}>
            <EditableText id="about_wholesale_sub" fallback="We work with hospitals, clinics, and private practices on bulk orders." />
          </p>
          <Link to="/bulk-orders" className="btn btn-primary"><EditableText id="about_wholesale_cta" fallback="Request Bulk Pricing" /></Link>
        </div>
      </section>
    </>
  )
}
