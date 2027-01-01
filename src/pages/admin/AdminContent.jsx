import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { uploadProductImage, validateImageFile } from '../../lib/uploadImage'
import { useSiteContent } from '../../context/SiteContentContext'
import { useSiteSettings } from '../../context/SiteSettingsContext'
import { CONTENT_SLOTS } from '../../data/contentSlots'

const DEFAULT_ANNOUNCEMENT = 'New Collection — Built for the Shift.'

export default function AdminContent() {
  const { content, refresh } = useSiteContent()
  const { settings, refresh: refreshSettings } = useSiteSettings()
  const [announcementDraft, setAnnouncementDraft] = useState(null)
  const [savingAnnouncement, setSavingAnnouncement] = useState(false)
  const [productPhotos, setProductPhotos] = useState([])
  const [loading, setLoading] = useState(true)
  const [pickerFor, setPickerFor] = useState(null) // slot key currently choosing from existing photos
  const [savingSlot, setSavingSlot] = useState(null)
  const [error, setError] = useState('')

  // Falls back to the saved value (or the default) until the admin starts
  // typing — after that, their in-progress edit takes over.
  const announcementValue = announcementDraft ?? (settings.announcement_text || DEFAULT_ANNOUNCEMENT)

  async function saveAnnouncement() {
    setSavingAnnouncement(true)
    setError('')
    const { error } = await supabase.from('site_settings').upsert({
      key: 'announcement_text', value: announcementDraft, updated_at: new Date().toISOString()
    })
    if (error) {
      setError(`Couldn't save the announcement banner: ${error.message}`)
    } else {
      await refreshSettings()
      setAnnouncementDraft(null)
    }
    setSavingAnnouncement(false)
  }

  function resetAnnouncement() {
    setAnnouncementDraft(DEFAULT_ANNOUNCEMENT)
  }

  useEffect(() => {
    let cancelled = false
    async function load() {
      const { data, error } = await supabase.from('products').select('name, image_url, colors_meta')
      if (cancelled) return
      if (!error && data) {
        const seen = new Set()
        const photos = []
        data.forEach(p => {
          if (p.image_url && !seen.has(p.image_url)) { seen.add(p.image_url); photos.push({ url: p.image_url, label: p.name }) }
          ;(p.colors_meta || []).forEach(c => {
            const urls = Array.isArray(c.images) && c.images.length ? c.images.filter(Boolean) : (c.image ? [c.image] : [])
            urls.forEach(url => {
              if (!seen.has(url)) { seen.add(url); photos.push({ url, label: `${p.name} — ${c.name}` }) }
            })
          })
        })
        setProductPhotos(photos)
      }
      setLoading(false)
    }
    load()
    return () => { cancelled = true }
  }, [])

  async function saveSlot(key, imageUrl, fit = 'cover', position = 'center', zoom = 100) {
    setSavingSlot(key)
    setError('')
    const { error } = await supabase.from('site_content').upsert({
      key, image_url: imageUrl, image_fit: fit, image_position: position, image_zoom: zoom, updated_at: new Date().toISOString()
    })
    if (error) {
      setError(`Couldn't save "${key}": ${error.message}`)
    } else {
      await refresh()
    }
    setSavingSlot(null)
    setPickerFor(null)
  }

  async function handleUpload(key, fileList) {
    const file = fileList?.[0]
    if (!file) return
    try {
      validateImageFile(file)
    } catch (err) {
      setError(err.message)
      return
    }
    setSavingSlot(key)
    setError('')
    try {
      const url = await uploadProductImage(file)
      await saveSlot(key, url)
    } catch (err) {
      setError(err?.message || 'Upload failed. Please try again.')
      setSavingSlot(null)
    }
  }

  return (
    <>
      <div className="admin-header-row">
        <h1>Site Content</h1>
      </div>
      <p style={{ color: 'var(--muted)', fontSize: 13.5, maxWidth: 620, marginBottom: 28 }}>
        Every decorative photo spot on the storefront, in one place. Pick from a photo you've already
        uploaded to a product, or upload something new. Leave a slot empty and it falls back to the
        site's default illustration.
      </p>

      {error && <div className="notice-banner error" style={{ marginBottom: 20 }}><p>{error}</p></div>}

      <div className="admin-content-card" style={{ marginBottom: 32, maxWidth: 620 }}>
        <h4>Top Announcement Banner</h4>
        <p style={{ color: 'var(--muted)', fontSize: 12.5, marginBottom: 14 }}>
          The scrolling strip shown at the very top of every page.
        </p>
        <textarea
          rows="2"
          value={announcementValue}
          onChange={e => setAnnouncementDraft(e.target.value)}
          style={{ width: '100%', background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--foreground)', padding: '10px 12px', fontFamily: 'var(--body)', fontSize: 13.5, resize: 'vertical' }}
        />
        <div className="admin-content-actions">
          <button type="button" className="btn-line" disabled={savingAnnouncement || announcementDraft === null} onClick={saveAnnouncement}>
            {savingAnnouncement ? 'Saving…' : 'Save'}
          </button>
          <button type="button" className="btn-line" disabled={savingAnnouncement} onClick={resetAnnouncement}>
            Reset to Default
          </button>
        </div>
      </div>

      <div className="admin-content-grid">
        {CONTENT_SLOTS.map(slot => {
          const current = content[slot.key]
          const saving = savingSlot === slot.key
          return (
            <div className="admin-content-card" key={slot.key}>
              <h4>{slot.label}</h4>
              <div className="admin-image-preview" style={{ maxWidth: 220 }}>
                {current
                  ? <img src={current.url} alt={slot.label} style={{ width: '100%', height: 'auto', display: 'block' }} />
                  : <div className="admin-content-empty">Using default illustration</div>}
              </div>
              <div className="admin-content-actions">
                <button type="button" className="btn-line" disabled={saving} onClick={() => setPickerFor(pickerFor === slot.key ? null : slot.key)}>
                  Choose Existing Photo
                </button>
                <label className="btn-line" style={{ cursor: 'pointer', textAlign: 'center' }}>
                  {saving ? 'Uploading…' : 'Upload New'}
                  <input type="file" accept="image/*" hidden disabled={saving} onChange={e => handleUpload(slot.key, e.target.files)} />
                </label>
                {current && (
                  <button type="button" className="btn-line" disabled={saving} onClick={() => saveSlot(slot.key, null)}>
                    Reset to Default
                  </button>
                )}
              </div>

              {pickerFor === slot.key && (
                <div className="admin-photo-picker">
                  {loading ? (
                    <p style={{ color: 'var(--muted)', fontSize: 12 }}>Loading photos…</p>
                  ) : productPhotos.length === 0 ? (
                    <p style={{ color: 'var(--muted)', fontSize: 12 }}>No product photos uploaded yet — upload one from a product first, or use "Upload New" above.</p>
                  ) : (
                    <div className="admin-photo-picker-grid">
                      {productPhotos.map(p => (
                        <button type="button" key={p.url} className="admin-photo-picker-item" title={p.label} onClick={() => saveSlot(slot.key, p.url)}>
                          <img src={p.url} alt={p.label} />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </>
  )
}
