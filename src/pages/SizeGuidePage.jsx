import { Link } from 'react-router-dom'
import BackButton from '../components/BackButton'
import { useState } from 'react'
import Reveal from '../components/Reveal'
import { SIZES } from '../data/products'
import EditableText from '../components/EditableText'

const SIZE_TABLE = [
  ['L', '104–112', '89–97', '109–117', '84–86'],
  ['XL', '114–122', '99–107', '119–127', '86–89'],
  ['XXL', '124–132', '109–117', '130–137', '89–91']
]

function estimateSize(heightCm, weightKg, fit) {
  // BMI, not weight alone — a tall, lean build and a short, heavier
  // build at the same weight need different sizes, and BMI is what
  // actually captures that. (Scrubs are loose/functional wear, so BMI
  // is a reasonable proxy without needing a full set of body
  // measurements.) ~24 BMI centers on 'L', each ~3.5 points moves one
  // size up or down.
  const bmi = weightKg / (heightCm / 100) ** 2
  let idx = Math.round((bmi - 24) / 3.5)
  if (fit === 'relaxed') idx += 1
  if (fit === 'fitted') idx -= 1
  idx = Math.max(0, Math.min(SIZES.length - 1, idx))
  return SIZES[idx]
}

// Every size recommendation is based on a relaxed fit — that's the only
// fit OATHWEAR scrubs are cut for, so there's no preference to ask for.
const FIT = 'relaxed'

export default function SizeGuidePage() {
  const [height, setHeight] = useState('')
  const [weight, setWeight] = useState('')
  const [result, setResult] = useState(null)

  function compute() {
    const h = parseFloat(height)
    const w = parseFloat(weight)
    if (!h || !w) {
      setResult({ text: 'Enter height and weight', note: 'We need both to estimate a starting size.' })
      return
    }
    if (h < 100 || h > 230) {
      setResult({ text: 'Check your height', note: 'Enter your height in centimeters (e.g. 175).' })
      return
    }
    if (w < 30 || w > 250) {
      setResult({ text: 'Check your weight', note: 'Enter your weight in kilograms (e.g. 78).' })
      return
    }
    setResult({ text: `Estimated size: ${estimateSize(h, w, FIT)}`, note: 'This is an estimate based on typical fit — check the chart below and product reviews for exact sizing.' })
  }

  return (
    <>
      <div className="page-header">
        <div className="wrap">
          <BackButton fallback="/" />
          <div className="breadcrumb"><Link to="/">Home</Link> / <span>Size Guide</span></div>
          <h1><EditableText id="sizeguide_title" fallback="Find Your Fit" /></h1>
          <p><EditableText id="sizeguide_sub" fallback="Measurements for every OATHWEAR size, plus a quick estimate based on your height and weight." /></p>
        </div>
      </div>

      <div className="wrap section" style={{ maxWidth: 780 }}>
        <Reveal>
          <span className="eyebrow"><EditableText id="sizeguide_table_eyebrow" fallback="Size Chart" /></span>
          <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 24, fontFamily: 'var(--mono)', fontSize: 13 }}>
            <thead>
              <tr>
                {['Size', 'Chest (cm)', 'Waist (cm)', 'Hip (cm)', 'Inseam (cm)'].map(h => (
                  <th key={h} style={{ padding: '13px 10px', borderBottom: '1px solid var(--border)', textAlign: 'left', color: 'var(--muted)', textTransform: 'uppercase', fontSize: 11 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {SIZE_TABLE.map(row => (
                <tr key={row[0]}>
                  {row.map((cell, i) => (
                    <td key={i} style={{ padding: '13px 10px', borderBottom: '1px solid var(--border)', color: 'var(--foreground)' }}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Reveal>

        <Reveal className="sg-find" style={{ marginTop: 60 }}>
          <span className="eyebrow"><EditableText id="sizeguide_finder_eyebrow" fallback="Find My Size" /></span>
          <p style={{ color: 'var(--muted)', margin: '14px 0 20px', fontSize: 14 }}><EditableText id="sizeguide_finder_sub" fallback="Tell us your height and weight for a starting estimate, based on our relaxed fit." /></p>
          <div className="sg-find-grid">
            <label className="sr-only" htmlFor="sg-height">Height in centimeters</label>
            <input id="sg-height" type="number" inputMode="numeric" min="100" max="230" placeholder="Height (cm)" value={height} onChange={e => setHeight(e.target.value)} />
            <label className="sr-only" htmlFor="sg-weight">Weight in kilograms</label>
            <input id="sg-weight" type="number" inputMode="numeric" min="30" max="250" placeholder="Weight (kg)" value={weight} onChange={e => setWeight(e.target.value)} />
            <button className="btn btn-outline sg-find-submit" style={{ justifyContent: 'center' }} onClick={compute}>Get My Size</button>
          </div>
          {result && (
            <div className="sg-result show" aria-live="polite">
              <b>{result.text}</b>
              <small>{result.note}</small>
            </div>
          )}
        </Reveal>
      </div>
    </>
  )
}