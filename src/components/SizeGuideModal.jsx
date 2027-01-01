import { useEffect, useState } from 'react'
import { SIZES } from '../data/products'
import { getSizeChart } from '../data/sizeCharts'
import { CloseIcon } from './Icons'
import { useFocusTrap } from '../hooks/useFocusTrap'

const SIZE_TABLE = [
  ['L', '104–112', '89–97', '109–117'],
  ['XL', '114–122', '99–107', '119–127'],
  ['XXL', '124–132', '109–117', '130–137']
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

export default function SizeGuideModal({ open, onClose, productName }) {
  const [height, setHeight] = useState('')
  const [weight, setWeight] = useState('')
  const [result, setResult] = useState(null)
  const panelRef = useFocusTrap(open)
  const chart = getSizeChart(productName)

  // Reset the mini-calculator each time the modal is reopened, so a
  // previous session's numbers don't linger silently.
  useEffect(() => {
    if (open) { setHeight(''); setWeight(''); setResult(null) }
  }, [open])

  useEffect(() => {
    if (!open) return
    function onKeyDown(e) { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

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
    setResult({ text: `Estimated size: ${estimateSize(h, w, FIT)}`, note: 'This is an estimate based on typical fit — check the chart above and reviews for exact sizing.' })
  }

  return (
    <div className={`modal-scrim ${open ? 'open' : ''}`} onClick={onClose} inert={open ? undefined : ''}>
      <div className="modal-panel" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Size guide" ref={panelRef}>
        <button className="modal-close" onClick={onClose} aria-label="Close"><CloseIcon /></button>
        <span className="eyebrow">Size Guide</span>
        <h2 style={{ fontFamily: 'var(--display)', fontSize: 27, fontWeight: 500, marginTop: 12, color: 'var(--foreground)' }}>Find your fit.</h2>
        {chart ? (
          <>
            <p style={{ fontFamily: 'var(--mono)', fontSize: 11, letterSpacing: '.04em', textTransform: 'uppercase', color: 'var(--muted)', margin: '14px 0 4px' }}>{chart.title}</p>
            <table>
              <thead><tr>{chart.columns.map(c => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>
                {chart.rows.map(row => (
                  <tr key={row[0]}>{row.map((cell, i) => <td key={i}>{cell}</td>)}</tr>
                ))}
              </tbody>
            </table>
            <small style={{ display: 'block', marginTop: 8, color: 'var(--muted)', fontFamily: 'var(--mono)', fontSize: 10.5 }}>All measurements are in cm.</small>
          </>
        ) : (
          <table>
            <thead><tr><th>Size</th><th>Chest (cm)</th><th>Waist (cm)</th><th>Hip (cm)</th></tr></thead>
            <tbody>
              {SIZE_TABLE.map(row => (
                <tr key={row[0]}>{row.map((cell, i) => <td key={i}>{cell}</td>)}</tr>
              ))}
            </tbody>
          </table>
        )}

        <div className="sg-find">
          <span className="eyebrow">Find My Size</span>
          <div className="sg-find-grid">
            <label className="sr-only" htmlFor="sgm-height">Height in centimeters</label>
            <input id="sgm-height" type="number" inputMode="numeric" min="100" max="230" placeholder="Height (cm)" value={height} onChange={e => setHeight(e.target.value)} />
            <label className="sr-only" htmlFor="sgm-weight">Weight in kilograms</label>
            <input id="sgm-weight" type="number" inputMode="numeric" min="30" max="250" placeholder="Weight (kg)" value={weight} onChange={e => setWeight(e.target.value)} />
            <button className="btn btn-outline sg-find-submit" style={{ justifyContent: 'center' }} onClick={compute}>Get My Size</button>
          </div>
          {result && (
            <div className="sg-result show" aria-live="polite">
              <b>{result.text}</b>
              <small>{result.note}</small>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}