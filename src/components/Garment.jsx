// Signature OATHWEAR visual system: technical flat-sketch illustrations
// of the garments themselves, rendered live in any colorway instead of
// relying on photography. Stitch lines always render in the accent color.
// Silhouette matches the OATH product reference: stand collar with a
// short snap placket, single chest pocket with an "OATH" embroidery
// label, and two lower patch pockets.

export default function Garment({ type = 'top', color = '#1C1D21', view = 'front' }) {
  if (view === 'detail') return <PocketDetail hex={color} />
  if (view === 'back') return <TopBack hex={color} />
  if (type === 'pants') return <Pants hex={color} />
  return <Top hex={color} />
}

const STITCH = 'var(--accent-strong)'
const DARK = 'rgba(0,0,0,.35)'

function Top({ hex }) {
  return (
    <svg viewBox="0 0 300 360" width="300" height="360" style={{ width: '100%', height: 'auto', maxWidth: '100%', display: 'block' }}>
      <path
        d="M95,46 L118,46 L128,58 L150,64 L172,58 L182,46 L205,46 Q250,54 245,120 Q225,124 215,124 Q222,232 222,335 Q150,345 78,335 Q78,232 85,124 Q75,124 55,120 Q50,54 95,46 Z"
        fill={hex} stroke={DARK} strokeWidth="1" />
      {/* stand collar + short placket */}
      <path d="M118,46 Q150,40 182,46 L172,58 Q150,52 128,58 Z" fill="none" stroke={STITCH} strokeWidth="1.1" opacity="0.85" />
      <line x1="150" y1="64" x2="150" y2="92" stroke={STITCH} strokeWidth="1.2" opacity="0.85" />
      <circle cx="150" cy="78" r="1.6" fill={STITCH} opacity="0.8" />
      <line x1="150" y1="100" x2="150" y2="330" stroke={DARK} strokeWidth="0.8" opacity="0.35" />
      {/* chest pocket with OATH label */}
      <rect x="176" y="110" width="42" height="46" rx="2" fill="none" stroke={STITCH} strokeWidth="1.1" opacity="0.9" />
      <text x="197" y="132" textAnchor="middle" fill={STITCH} fontFamily="IBM Plex Mono" fontSize="8.5" letterSpacing="1" opacity="0.9">OATH</text>
      {/* lower patch pockets */}
      <path d="M92,205 h48 v72 q-24,14 -48,0 z" fill="none" stroke={STITCH} strokeWidth="1.1" opacity="0.75" />
      <path d="M160,205 h48 v72 q-24,14 -48,0 z" fill="none" stroke={STITCH} strokeWidth="1.1" opacity="0.75" />
      <line x1="222" y1="124" x2="245" y2="120" stroke={STITCH} strokeWidth="1" opacity="0.7" />
      <line x1="78" y1="124" x2="55" y2="120" stroke={STITCH} strokeWidth="1" opacity="0.7" />
    </svg>
  )
}

function TopBack({ hex }) {
  return (
    <svg viewBox="0 0 300 360" width="300" height="360" style={{ width: '100%', height: 'auto', maxWidth: '100%', display: 'block' }}>
      <path
        d="M95,46 L205,46 Q250,54 245,120 Q225,124 215,124 Q222,232 222,335 Q150,345 78,335 Q78,232 85,124 Q75,124 55,120 Q50,54 95,46 Z"
        fill={hex} stroke={DARK} strokeWidth="1" />
      <path d="M150,46 L150,150" fill="none" stroke={DARK} strokeWidth="0.8" opacity="0.35" />
      <path d="M110,46 Q150,60 190,46" fill="none" stroke={STITCH} strokeWidth="1" opacity="0.7" />
    </svg>
  )
}

function PocketDetail({ hex }) {
  return (
    <svg viewBox="0 0 300 360" width="300" height="360" style={{ width: '100%', height: 'auto', maxWidth: '100%', display: 'block' }}>
      <rect x="0" y="0" width="300" height="360" fill={hex} />
      <rect x="70" y="130" width="160" height="120" rx="4" fill="none" stroke={STITCH} strokeWidth="2" />
      <text x="150" y="200" textAnchor="middle" fill={STITCH} fontFamily="IBM Plex Mono" fontSize="20" letterSpacing="3">OATH</text>
      <line x1="90" y1="220" x2="210" y2="220" stroke={STITCH} strokeWidth="1.2" opacity="0.6" />
      <text x="150" y="290" textAnchor="middle" fill={STITCH} fontFamily="IBM Plex Mono" fontSize="11" letterSpacing="1">DOUBLE-STITCH · 6mm</text>
    </svg>
  )
}

function Pants({ hex }) {
  return (
    <svg viewBox="0 0 300 380" width="300" height="380" style={{ width: '100%', height: 'auto', maxWidth: '100%', display: 'block' }}>
      <path d="M90,42 L150,42 L150,190 L112,358 L64,358 L74,120 Z" fill={hex} stroke={DARK} strokeWidth="1" />
      <path d="M150,42 L210,42 L226,120 L236,358 L188,358 L150,190 Z" fill={hex} stroke={DARK} strokeWidth="1" />
      <rect x="86" y="18" width="128" height="26" rx="5" fill={hex} stroke={STITCH} strokeWidth="1.1" />
      <path d="M140,31 q10,10 20,0" fill="none" stroke={STITCH} strokeWidth="1.3" />
      {/* cargo pocket, right leg — matches reference photo */}
      <rect x="196" y="220" width="36" height="46" rx="2" fill="none" stroke={STITCH} strokeWidth="1.1" opacity="0.85" />
      <line x1="200" y1="230" x2="228" y2="230" stroke={STITCH} strokeWidth="1" opacity="0.6" />
      <line x1="80" y1="150" x2="65" y2="185" stroke={STITCH} strokeWidth="1" opacity="0.7" />
      <line x1="220" y1="150" x2="235" y2="185" stroke={STITCH} strokeWidth="1" opacity="0.7" />
    </svg>
  )
}
