import { useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { compressImage, BUCKET, REVIEW_BUCKET, REVIEW_COMPRESS_OPTIONS } from '../../lib/uploadImage'

// Which photos live in which bucket, when a photo already counts as "small
// enough" to leave alone, and how to shrink it.
const BUCKET_INFO = {
  [BUCKET]: { label: 'Product & site photos', skipBelow: 200 * 1024, options: {} },
  [REVIEW_BUCKET]: { label: 'Review photos', skipBelow: 100 * 1024, options: REVIEW_COMPRESS_OPTIONS }
}

// "https://xxx.supabase.co/storage/v1/object/public/<bucket>/<path>" -> { bucket, path }
function parseStorageUrl(url) {
  if (typeof url !== 'string') return null
  const m = url.match(/\/storage\/v1\/object\/public\/([^/]+)\/(.+?)(?:\?.*)?$/)
  if (!m || !BUCKET_INFO[m[1]]) return null
  return { bucket: m[1], path: decodeURIComponent(m[2]) }
}

// Supabase returns at most 1,000 rows per request, so read page by page.
async function fetchAll(table, columns, orderBy) {
  const rows = []
  const PAGE = 1000
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from(table).select(columns).order(orderBy).range(from, from + PAGE - 1)
    if (error) throw new Error(`${table}: ${error.message}`)
    rows.push(...(data || []))
    if (!data || data.length < PAGE) break
  }
  return rows
}

// A write that Row Level Security refuses does not raise an error — it just
// changes zero rows. So every update below asks for the changed rows back and
// only counts as successful if one really changed.
async function updateProduct(id, replacements) {
  const { data, error } = await supabase.from('products').select('image_url, colors_meta').eq('id', id).single()
  if (error || !data) return false
  let imageUrl = data.image_url
  const colorsMeta = JSON.parse(JSON.stringify(data.colors_meta || []))
  replacements.forEach(({ oldUrl, newUrl }) => {
    if (imageUrl === oldUrl) imageUrl = newUrl
    colorsMeta.forEach(meta => {
      if (Array.isArray(meta.images)) {
        meta.images.forEach((u, idx) => { if (u === oldUrl) meta.images[idx] = newUrl })
      } else if (meta.image === oldUrl) {
        meta.image = newUrl
      }
    })
  })
  const { data: changed, error: updateError } = await supabase.from('products')
    .update({ image_url: imageUrl, colors_meta: colorsMeta }).eq('id', id).select('id')
  return !updateError && (changed || []).length > 0
}

async function updateSiteContent(key, replacements) {
  const { data, error } = await supabase.from('site_content').select('image_url').eq('key', key).single()
  if (error || !data) return false
  const hit = replacements.find(r => r.oldUrl === data.image_url)
  if (!hit) return true // it already points somewhere else — nothing to change
  const { data: changed, error: updateError } = await supabase.from('site_content')
    .update({ image_url: hit.newUrl }).eq('key', key).select('key')
  return !updateError && (changed || []).length > 0
}

async function updateReview(id, replacements) {
  const { data, error } = await supabase.from('reviews').select('images').eq('id', id).single()
  if (error || !data) return false
  const images = (Array.isArray(data.images) ? data.images : [])
    .map(u => replacements.find(r => r.oldUrl === u)?.newUrl || u)
  const { data: changed, error: updateError } = await supabase.from('reviews')
    .update({ images }).eq('id', id).select('id')
  return !updateError && (changed || []).length > 0
}

const UPDATERS = { product: updateProduct, content: updateSiteContent, review: updateReview }

function ownerText(o) {
  if (o.type === 'product') return `Product: ${o.label}`
  if (o.type === 'content') return `Site photo: ${o.label}`
  return `Review: ${o.label}`
}

const kb = n => `${(n / 1024).toFixed(0)}KB`
const mb = n => `${(n / 1024 / 1024).toFixed(1)}MB`

// Runs entirely in the browser using the same compressImage() the normal
// upload flow uses, applied to photos that were uploaded before the current
// rules existed. It covers every photo the site has stored: product photos,
// the decorative Site Content photos, and customers' review photos.
export default function AdminRecompressImages() {
  const [status, setStatus] = useState('idle') // idle | scanning | scanned | applying | done
  const [rows, setRows] = useState([]) // { url, bucket, path, owners, oldBytes, newBytes, newFile, newUrl, state: 'pending'|'skipped'|'done'|'failed', note }
  const [error, setError] = useState(null)
  const [warnings, setWarnings] = useState([])
  const [cleanup, setCleanup] = useState([]) // [{ bucket, path, bytes }] replaced files that are safe to delete
  const [cleaning, setCleaning] = useState(false)
  const [cleanupResult, setCleanupResult] = useState(null)

  async function scan() {
    setStatus('scanning')
    setError(null)
    setRows([])
    setWarnings([])
    setCleanup([])
    setCleanupResult(null)

    const [productsR, contentR, reviewsR] = await Promise.allSettled([
      fetchAll('products', 'id, name, image_url, colors_meta', 'id'),
      fetchAll('site_content', 'key, image_url', 'key'),
      fetchAll('reviews', 'id, customer_name, images', 'id')
    ])
    const warns = []
    const pick = (r, name) => {
      if (r.status === 'fulfilled') return r.value
      warns.push(`Couldn't read ${name}: ${r.reason?.message || r.reason}. Its photos are left out of this scan.`)
      return null
    }
    const products = pick(productsR, 'products')
    const content = pick(contentR, 'site photos')
    const reviews = pick(reviewsR, 'reviews')
    if (!products && !content && !reviews) {
      setError(warns.join(' '))
      setStatus('idle')
      return
    }
    setWarnings(warns)

    // Every photo URL, with everything that uses it.
    const refs = new Map()
    function addRef(url, owner) {
      const loc = parseStorageUrl(url)
      if (!loc) return
      const entry = refs.get(url) || { ...loc, owners: [] }
      if (!entry.owners.some(o => o.type === owner.type && o.id === owner.id)) entry.owners.push(owner)
      refs.set(url, entry)
    }
    ;(products || []).forEach(p => {
      const owner = { type: 'product', id: p.id, label: p.name }
      addRef(p.image_url, owner)
      ;(p.colors_meta || []).forEach(meta => {
        if (Array.isArray(meta.images)) meta.images.forEach(u => addRef(u, owner))
        else if (meta.image) addRef(meta.image, owner)
      })
    })
    ;(content || []).forEach(c => addRef(c.image_url, { type: 'content', id: c.key, label: c.key }))
    ;(reviews || []).forEach(r => {
      const owner = { type: 'review', id: r.id, label: r.customer_name || 'Anonymous' }
      ;(Array.isArray(r.images) ? r.images : []).forEach(u => addRef(u, owner))
    })

    const scanned = []
    for (const [url, entry] of refs) {
      const { bucket, path, owners } = entry
      const info = BUCKET_INFO[bucket]
      try {
        const res = await fetch(url)
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const blob = await res.blob()
        const oldBytes = blob.size

        if (oldBytes < info.skipBelow) {
          scanned.push({ url, bucket, path, owners, oldBytes, newBytes: null, state: 'skipped', note: 'Already small' })
        } else {
          const originalFile = new File([blob], path.split('/').pop(), { type: blob.type })
          const compressed = await compressImage(originalFile, info.options)
          if (compressed.size >= oldBytes) {
            scanned.push({ url, bucket, path, owners, oldBytes, newBytes: null, state: 'skipped', note: "Didn't shrink" })
          } else {
            scanned.push({ url, bucket, path, owners, oldBytes, newBytes: compressed.size, newFile: compressed, state: 'pending' })
          }
        }
      } catch (err) {
        scanned.push({ url, bucket, path, owners, oldBytes: null, newBytes: null, state: 'failed', note: err.message })
      }
      setRows([...scanned])
    }

    setStatus('scanned')
  }

  async function apply() {
    setStatus('applying')
    const work = rows.map(r => ({ ...r }))
    // owner type -> owner id -> the photos to swap in that owner
    const swaps = { product: new Map(), content: new Map(), review: new Map() }

    // 1) Upload every new, smaller file.
    for (const row of work) {
      if (row.state !== 'pending') continue
      try {
        const newPath = `${crypto.randomUUID()}.${row.newFile.name.split('.').pop()}`
        const { error: uploadError } = await supabase.storage.from(row.bucket).upload(newPath, row.newFile, {
          cacheControl: '31536000',
          upsert: false,
          contentType: row.newFile.type
        })
        if (uploadError) throw uploadError
        row.newUrl = supabase.storage.from(row.bucket).getPublicUrl(newPath).data.publicUrl
        row.uploaded = true
        row.owners.forEach(o => {
          const map = swaps[o.type]
          if (!map.has(o.id)) map.set(o.id, [])
          map.get(o.id).push({ oldUrl: row.url, newUrl: row.newUrl })
        })
      } catch (err) {
        row.state = 'failed'
        row.note = err.message
      }
      setRows([...work])
    }

    // 2) Point everything that used an old photo at its new one — once per
    //    product / site photo / review, even if it uses several photos.
    const ownerOk = new Map()
    for (const type of Object.keys(swaps)) {
      for (const [id, replacements] of swaps[type]) {
        let ok = false
        try { ok = await UPDATERS[type](id, replacements) } catch { ok = false }
        ownerOk.set(`${type}:${id}`, ok)
      }
    }

    // 3) An old file only becomes deletable if EVERYTHING that used it moved over.
    const deletable = []
    work.forEach(row => {
      if (!row.uploaded) return
      if (row.owners.every(o => ownerOk.get(`${o.type}:${o.id}`) === true)) {
        row.state = 'done'
        deletable.push({ bucket: row.bucket, path: row.path, bytes: row.oldBytes })
      } else {
        row.state = 'failed'
        row.note = "Uploaded, but updating where it's used didn't fully work — the original is still in place."
      }
    })
    setRows(work)
    setCleanup(deletable)
    setStatus('done')
  }

  async function deleteOldFiles() {
    const ok = window.confirm(
      `Permanently delete ${cleanup.length} old photo file(s) from Supabase Storage?\n\n` +
      'These were replaced by smaller copies, and nothing on the site should use them any more. ' +
      "Before deleting, this re-checks every product, site photo, review and setting, and skips any file that is still referenced. This can't be undone."
    )
    if (!ok) return
    setCleaning(true)
    setCleanupResult(null)
    try {
      // Safety net: read everything that could still point at a photo, fresh.
      const [products, content, reviews, settings] = await Promise.all([
        fetchAll('products', 'id, image_url, colors_meta', 'id'),
        fetchAll('site_content', 'key, image_url', 'key'),
        fetchAll('reviews', 'id, images', 'id'),
        fetchAll('site_settings', 'key, value', 'key')
      ])
      const haystack = JSON.stringify([products, content, reviews, settings])
      const safe = cleanup.filter(f => !haystack.includes(f.path))
      const stillUsed = cleanup.length - safe.length

      let deleted = 0
      let blocked = 0
      let errorMessage = ''
      for (const bucket of Object.keys(BUCKET_INFO)) {
        const paths = safe.filter(f => f.bucket === bucket).map(f => f.path)
        for (let i = 0; i < paths.length; i += 50) {
          const chunk = paths.slice(i, i + 50)
          const { data, error: removeError } = await supabase.storage.from(bucket).remove(chunk)
          if (removeError) { blocked += chunk.length; errorMessage = removeError.message; continue }
          // Storage reports what it actually removed; a policy that refuses the
          // delete returns an empty list instead of an error.
          const removed = Array.isArray(data) ? data.length : 0
          deleted += removed
          blocked += chunk.length - removed
        }
      }
      setCleanupResult({ deleted, blocked, stillUsed, errorMessage })
      if (blocked === 0 && stillUsed === 0) setCleanup([])
    } catch (err) {
      setCleanupResult({ failed: `Couldn't double-check what is still in use, so nothing was deleted (${err.message}).` })
    }
    setCleaning(false)
  }

  function reset() {
    setStatus('idle')
    setRows([])
    setCleanup([])
    setCleanupResult(null)
    setWarnings([])
    setError(null)
  }

  const pendingCount = rows.filter(r => r.state === 'pending').length
  const groups = Object.entries(BUCKET_INFO).map(([bucket, info]) => {
    const own = rows.filter(r => r.bucket === bucket)
    return {
      bucket,
      label: info.label,
      photos: own.length,
      pending: own.filter(r => r.state === 'pending' || r.state === 'done').length,
      oldBytes: own.filter(r => r.newBytes).reduce((s, r) => s + r.oldBytes, 0),
      newBytes: own.filter(r => r.newBytes).reduce((s, r) => s + r.newBytes, 0)
    }
  }).filter(g => g.photos > 0)
  const savedBytes = groups.reduce((s, g) => s + (g.oldBytes - g.newBytes), 0)

  return (
    <>
      <div className="admin-header-row">
        <h1>Recompress All Photos</h1>
      </div>
      <p style={{ color: 'var(--muted)', fontSize: 13.5, marginTop: -16, marginBottom: 28, maxWidth: 680 }}>
        Photos uploaded before the automatic compression existed are still at their original, often
        much larger size — and Supabase's free plan limits both storage space and monthly downloads.
        This covers every photo the site keeps: product photos, the decorative photos from Site Content,
        and customers' review photos. It shrinks each one the same way new uploads are handled now and
        repoints whatever used it. Nothing is changed until you press Apply, and old files are only
        deleted if you ask.
      </p>

      {status === 'idle' && <button className="btn btn-primary" onClick={scan}>Scan All Photos</button>}

      {error && (
        <div className="notice-banner warning" style={{ marginTop: 20 }}>
          <p>Couldn&apos;t load anything to scan: {error}</p>
        </div>
      )}
      {warnings.map(w => (
        <div key={w} className="notice-banner warning" style={{ marginTop: 12 }}><p>{w}</p></div>
      ))}

      {(status === 'scanning' || status === 'scanned' || status === 'applying' || status === 'done') && rows.length > 0 && (
        <>
          <div className="stats-cards-grid" style={{ margin: '20px 0' }}>
            {groups.map(g => (
              <div key={g.bucket} className="stats-card">
                <p className="stats-card-value">{g.photos}</p>
                <p className="stats-card-label">{g.label}</p>
                <p style={{ color: 'var(--muted)', fontSize: 12, marginTop: 6 }}>
                  {g.newBytes > 0 ? `${mb(g.oldBytes)} → ${mb(g.newBytes)}` : 'nothing to shrink'}
                </p>
              </div>
            ))}
            {savedBytes > 0 && (
              <div className="stats-card">
                <p className="stats-card-value">{mb(savedBytes)}</p>
                <p className="stats-card-label">{status === 'done' ? 'Saved' : 'Will be saved'}</p>
              </div>
            )}
          </div>

          <div className="admin-table-scroll">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Photo</th>
                  <th>Used by</th>
                  <th>Old size</th>
                  <th>New size</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.url}>
                    <td style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={`${r.bucket}/${r.path}`}>{r.path}</td>
                    <td style={{ fontSize: 12.5 }}>
                      {r.owners.slice(0, 2).map(ownerText).join(', ')}
                      {r.owners.length > 2 && ` +${r.owners.length - 2} more`}
                    </td>
                    <td>{r.oldBytes ? kb(r.oldBytes) : '—'}</td>
                    <td>{r.newBytes ? kb(r.newBytes) : '—'}</td>
                    <td>
                      {r.state === 'pending' && <span style={{ color: 'var(--accent-strong)' }}>Ready</span>}
                      {r.state === 'skipped' && <span style={{ color: 'var(--muted)' }}>Skipped — {r.note}</span>}
                      {r.state === 'done' && <span style={{ color: 'var(--accent-strong)' }}>Done</span>}
                      {r.state === 'failed' && <span className="field-error" style={{ margin: 0 }}>Failed — {r.note}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {status === 'scanned' && pendingCount > 0 && (
            <button className="btn btn-primary" style={{ marginTop: 20 }} onClick={apply}>
              Apply — Replace {pendingCount} Photo{pendingCount === 1 ? '' : 's'}
            </button>
          )}
          {status === 'scanned' && pendingCount === 0 && (
            <p style={{ color: 'var(--muted)', marginTop: 20 }}>Nothing to do — every photo is already small enough.</p>
          )}
          {status === 'applying' && <p style={{ color: 'var(--muted)', marginTop: 20 }}>Applying — please don&apos;t close this page…</p>}

          {status === 'done' && (
            <div style={{ marginTop: 20 }}>
              <p style={{ color: 'var(--accent-strong)' }}>Done. The site now serves the smaller versions.</p>

              {cleanup.length > 0 && (
                <div className="notice-banner" style={{ marginTop: 14 }}>
                  <p>
                    {cleanup.length} old file{cleanup.length === 1 ? '' : 's'} ({mb(cleanup.reduce((s, f) => s + (f.bytes || 0), 0))}) {cleanup.length === 1 ? 'is' : 'are'} no
                    longer used but still take up storage space. Check that the site looks right first, then free the space:
                  </p>
                  <button className="btn btn-outline" style={{ marginTop: 10 }} onClick={deleteOldFiles} disabled={cleaning}>
                    {cleaning ? 'Deleting…' : `Delete ${cleanup.length} old file${cleanup.length === 1 ? '' : 's'}`}
                  </button>
                </div>
              )}

              {cleanupResult && (
                <div className={`notice-banner ${cleanupResult.failed || cleanupResult.blocked ? 'warning' : ''}`} style={{ marginTop: 14 }}>
                  {cleanupResult.failed ? (
                    <p>{cleanupResult.failed}</p>
                  ) : (
                    <>
                      <p>
                        Deleted {cleanupResult.deleted} old file{cleanupResult.deleted === 1 ? '' : 's'}.
                        {cleanupResult.stillUsed > 0 && ` ${cleanupResult.stillUsed} were skipped because something still uses them.`}
                      </p>
                      {cleanupResult.blocked > 0 && (
                        <p style={{ marginTop: 6 }}>
                          Supabase didn&apos;t allow deleting {cleanupResult.blocked} file{cleanupResult.blocked === 1 ? '' : 's'} from here
                          {cleanupResult.errorMessage ? ` (${cleanupResult.errorMessage})` : ' (a Storage policy blocks deletes)'}.
                          Run <code>oathwear-storage-delete-policies.sql</code> once in the SQL Editor to allow admins to delete, then press the button again —
                          or delete them in the Supabase dashboard under Storage.
                        </p>
                      )}
                    </>
                  )}
                </div>
              )}

              <button className="btn-line" style={{ marginTop: 18 }} onClick={reset}>Scan again</button>
            </div>
          )}
        </>
      )}
    </>
  )
}
