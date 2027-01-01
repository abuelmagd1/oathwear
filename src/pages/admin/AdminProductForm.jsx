import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { supabase } from '../../lib/supabaseClient'
import { uploadProductImage, validateImageFile } from '../../lib/uploadImage'
import { COLORS, SIZES, CATEGORIES } from '../../data/products'
import { useProducts } from '../../context/ProductsContext'

const BADGES = ['', 'NEW', 'SALE', 'BEST SELLER']
const TYPES = ['set', 'top', 'pants']

function slugify(text) {
  return text.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}

// Compares the stock grid as it is right now against the snapshot taken
// when the page loaded, and returns one op per cell that actually
// changed  not the whole grid. Covers three cases: a cell the admin
// edited, a brand-new color with no prior snapshot entry, and a color
// that existed at load time but is gone now (renamed away or removed),
// which gets zeroed out rather than left as invisible leftover stock.
function diffStockOps(stockAtLoad, currentStock, currentColorNames) {
  const ops = []
  currentColorNames.forEach(name => {
    SIZES.forEach(size => {
      const newQty = Math.max(0, parseInt(currentStock[name]?.[size], 10) || 0)
      const oldQty = stockAtLoad[name]?.[size]
      if (oldQty === undefined || Number(oldQty) !== newQty) {
        // expectedQty is what this admin's screen showed for this cell when
        // the page loaded. The server checks it still matches before writing,
        // so an order (or another admin) that changed this exact cell while
        // this form was open doesn't get silently overwritten.
        ops.push({ color: name, size, qty: newQty, expectedQty: oldQty === undefined ? 0 : Number(oldQty) })
      }
    })
  })
  Object.keys(stockAtLoad).forEach(name => {
    if (currentColorNames.includes(name)) return
    SIZES.forEach(size => {
      if (stockAtLoad[name]?.[size] != null) ops.push({ color: name, size, qty: 0, expectedQty: Number(stockAtLoad[name][size]) || 0 })
    })
  })
  return ops
}

const emptyForm = {
  id: '', slug: '', name: '', type: 'set', category: 'men', gender: "Men's Scrubs",
  price: '', compareAt: '', badge: '', rating: '5.0', reviews: '0',
  featured: false, bestSeller: false, description: ''
}

// One entry per admin-defined color. `images` holds every photo for this
// color, in order: each item is either an existing uploaded photo (`url`
// set, `file` null) or a newly picked one this session (`file` set, not
// yet uploaded, with a local `preview` for display)  kept separate so
// only what actually changed gets re-uploaded on save.
function emptyColor() {
  return { key: crypto.randomUUID(), name: '', hex: '#254559', images: [], fit: 'cover', position: 'center', zoom: 100 }
}

function emptyColorImage(overrides) {
  return { key: crypto.randomUUID(), url: null, file: null, preview: null, ...overrides }
}

export default function AdminProductForm() {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const { refresh: refreshProducts } = useProducts()

  const [form, setForm] = useState(emptyForm)
  const [colors, setColors] = useState([emptyColor()])
  const [stock, setStock] = useState({})
  const [mainImage, setMainImage] = useState(null)   // existing uploaded URL
  const [mainImageFile, setMainImageFile] = useState(null) // newly picked File
  const [mainImagePreview, setMainImagePreview] = useState(null)
  const [loading, setLoading] = useState(isEdit)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState({})
  const [idLocked, setIdLocked] = useState(isEdit)
  // True once the admin has actually changed something  guards the
  // leave-without-saving warning below, and is deliberately NOT set by
  // the initial `load()` effect populating an existing product's data.
  const [dirty, setDirty] = useState(false)
  // Which dropzone (a color's `key`, or 'main') the user is currently
  // dragging a file over, for the drag-active highlight; null when
  // nothing's being dragged.
  const [dragOver, setDragOver] = useState(null)

  // A typed field or a new upload is real work the admin would not want
  // to lose  warn before a refresh/tab-close throws it away. This can
  // only catch browser-level navigation (refresh, close, typing a new
  // URL); the in-app "Back to Products" link below has its own confirm
  // for the same reason, since React Router navigation doesn't fire
  // beforeunload at all.
  useEffect(() => {
    function handler(e) {
      if (!dirty) return
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [dirty])

  // Every preview is a blob: URL created with URL.createObjectURL, which
  // stays alive (and holds the underlying file's memory) until it's
  // explicitly revoked or the page fully reloads  a plain SPA
  // navigation away from this form does neither on its own. This sweeps
  // up whatever's still outstanding when the admin leaves the page,
  // however they leave it. A ref (kept current every render, below)
  // rather than the state itself in the effect's closure, so the
  // unmount cleanup sees the latest previews and not just whatever was
  // on screen when the form first mounted.
  const latestPreviewsRef = useRef({ mainImagePreview, colors })
  // Snapshot of stock exactly as it was loaded from the DB (color name ->
  // size -> qty), taken once and never updated afterward by typing in the
  // grid. On save this is diffed against the live `stock` state so only
  // the cells the admin actually changed get written  one cell at a
  // time via adjust_product_stock  instead of overwriting every variant
  // with whatever this page happened to load at open time, which would
  // silently undo any order placed while this page was sitting open.
  const stockAtLoadRef = useRef({})
  latestPreviewsRef.current = { mainImagePreview, colors }
  useEffect(() => {
    return () => {
      const { mainImagePreview: mp, colors: cs } = latestPreviewsRef.current
      if (mp) URL.revokeObjectURL(mp)
      cs.forEach(c => c.images.forEach(img => { if (img.preview) URL.revokeObjectURL(img.preview) }))
    }
  }, [])

  useEffect(() => {
    if (!isEdit) return
    let cancelled = false
    async function load() {
      const { data, error } = await supabase.from('products').select('*').eq('id', id).single()
      if (cancelled) return
      if (error || !data) {
        setErrors({ form: "Couldn't load this product  it may have been deleted." })
        setLoading(false)
        return
      }
      setForm({
        id: data.id, slug: data.slug, name: data.name, type: data.type, category: data.category,
        gender: data.gender, price: String(data.price), compareAt: data.compare_at != null ? String(data.compare_at) : '',
        badge: data.badge || '', rating: String(data.rating), reviews: String(data.reviews),
        featured: data.featured, bestSeller: data.best_seller, description: data.description
      })

      // Prefer the admin's own saved color definitions (colors_meta). Older
      // products created before this feature only have a plain color-name
      // list, so fall back to the built-in palette for those  the admin
      // can then rename them, change the hex, or attach photos going
      // forward, same as any other color.
      const savedMeta = Array.isArray(data.colors_meta) ? data.colors_meta : []
      const names = data.colors || []
      const loadedColors = names.length
        ? names.map(name => {
            const meta = savedMeta.find(m => m.name === name)
            const urls = Array.isArray(meta?.images) && meta.images.length ? meta.images.filter(Boolean) : (meta?.image ? [meta.image] : [])
            return {
              key: crypto.randomUUID(),
              name,
              hex: meta?.hex || COLORS[name] || '#254559',
              images: urls.map(url => emptyColorImage({ url }))
            }
          })
        : [emptyColor()]
      setColors(loadedColors)
      setStock(data.variants || {})
      stockAtLoadRef.current = data.variants || {}
      setMainImage(data.image_url || null)
      setLoading(false)
    }
    load()
    return () => { cancelled = true }
  }, [id, isEdit])

  function update(field, value) {
    setDirty(true)
    setForm(f => {
      const next = { ...f, [field]: value }
      if (field === 'name' && !idLocked) {
        const s = slugify(value)
        next.slug = s
        next.id = s
      }
      if (field === 'category') {
        const defaultGender = value === 'men' ? "Men's Scrubs" : value === 'women' ? "Women's Scrubs" : 'Unisex'
        if (!f.gender) next.gender = defaultGender
      }
      return next
    })
    if (errors[field]) setErrors(e => ({ ...e, [field]: null }))
  }

  function updateId(value) {
    setIdLocked(true)
    update('id', slugify(value))
  }

  function updateSlug(value) {
    setIdLocked(true)
    update('slug', slugify(value))
  }

  // Renaming a color must carry its stock numbers along with it  the
  // stock grid is keyed by color name, so a plain rename would otherwise
  // silently strand the old numbers under a name that no longer exists.
  function updateColor(key, field, value) {
    setDirty(true)
    if (field === 'name') {
      // Stock is always keyed by the TRIMMED color name (see updateStock),
      // so the old/new keys compared here must be trimmed too  otherwise
      // a name with invisible leading/trailing whitespace (a stray space,
      // a pasted non-breaking space, etc.) moves stock to a key that
      // won't match the trimmed name used at save time, and the numbers
      // the admin just typed silently get overwritten with 0 on Save.
      const oldName = colors.find(c => c.key === key)?.name?.trim()
      const newName = value.trim()
      if (oldName && newName && oldName !== newName) {
        setStock(prev => {
          if (!(oldName in prev)) return prev
          const { [oldName]: moved, ...rest } = prev
          return { ...rest, [newName]: moved }
        })
      }
    }
    setColors(prev => prev.map(c => c.key === key ? { ...c, [field]: value } : c))
    if (errors.colors) setErrors(e => ({ ...e, colors: null }))
  }

  // Accepts one or several files at once (the file input's `multiple`, or
  // a multi-file drag-drop) and appends each as a new photo for this
  // color, keeping any photos already there.
  //
  // This used to bail out on the FIRST invalid file in the batch and
  // discard the whole selection  so picking three good photos and one
  // that was, say, a PDF by mistake threw away all four instead of just
  // rejecting the one bad one. That's the "picked photos, nothing
  // happened" complaint this was probably causing: from the admin's
  // side it looked like the upload silently did nothing, when it had
  // actually accepted-then-dropped everything over one bad file with no
  // visible trace of which one. Now every valid file in the batch is
  // kept, and only the rejected ones are named in the error.
  function handleColorImagePick(key, fileList) {
    const files = Array.from(fileList || [])
    if (!files.length) return
    const newImages = []
    const rejected = []
    for (const file of files) {
      try {
        validateImageFile(file)
        newImages.push(emptyColorImage({ file, preview: URL.createObjectURL(file) }))
      } catch (err) {
        rejected.push(err.message)
      }
    }
    if (newImages.length) {
      setDirty(true)
      setColors(prev => prev.map(c => c.key === key ? { ...c, images: [...c.images, ...newImages] } : c))
    }
    setErrors(e => ({ ...e, colors: rejected.length ? rejected.join(' ') : (newImages.length ? null : e.colors) }))
  }

  function removeColorImage(key, imageKey) {
    setDirty(true)
    setColors(prev => prev.map(c => {
      if (c.key !== key) return c
      const target = c.images.find(img => img.key === imageKey)
      if (target?.preview) URL.revokeObjectURL(target.preview)
      return { ...c, images: c.images.filter(img => img.key !== imageKey) }
    }))
  }

  function addColor() {
    setDirty(true)
    setColors(prev => [...prev, emptyColor()])
  }

  // Removing a color throws away its stock numbers and every photo
  // attached to it, and there's no undo  a stray tap on the wrong ""
  // used to lose all of that instantly. Only asks for confirmation once
  // there's actually something to lose (a name typed or a photo
  // uploaded); an empty row added by mistake still removes instantly, so
  // the confirm doesn't get in the way of the common case it isn't
  // protecting against.
  function removeColor(key) {
    const target = colors.find(c => c.key === key)
    const hasContent = Boolean(target?.name.trim() || target?.images.length)
    if (hasContent && !window.confirm(`Remove "${target.name || 'this color'}"? This deletes its ${target.images.length} photo(s) and stock numbers.`)) {
      return
    }
    setDirty(true)
    target?.images.forEach(img => { if (img.preview) URL.revokeObjectURL(img.preview) })
    setColors(prev => {
      const next = prev.filter(c => c.key !== key)
      if (target?.name?.trim()) {
        setStock(s => {
          const copy = { ...s }
          delete copy[target.name.trim()]
          return copy
        })
      }
      return next.length ? next : [emptyColor()]
    })
  }

  function updateStock(colorName, size, value) {
    setDirty(true)
    // Always key stock by the TRIMMED name  this must match the trimmed
    // name diffStockOps() and handleSubmit() use at save time, or a color
    // name with invisible leading/trailing whitespace stores the typed
    // quantities under a key that save-time code never looks up, and they
    // get silently zeroed out instead of saved.
    const key = colorName.trim()
    setStock(prev => ({ ...prev, [key]: { ...(prev[key] || {}), [size]: value } }))
  }

  function handleMainImagePick(fileList) {
    const file = fileList?.[0]
    if (!file) return
    try {
      validateImageFile(file)
    } catch (err) {
      setErrors(e => ({ ...e, form: err.message }))
      return
    }
    setDirty(true)
    if (mainImagePreview) URL.revokeObjectURL(mainImagePreview)
    setMainImageFile(file)
    setMainImagePreview(URL.createObjectURL(file))
    setErrors(e => ({ ...e, form: null }))
  }

  // Shared by both dropzones (main photo and per-color) so drag-and-drop
  // and the ordinary click-to-browse file input run through the exact
  // same validation and state updates  dropping a file behaves
  // identically to picking it from the file dialog.
  function handleDrop(e, key) {
    e.preventDefault()
    setDragOver(null)
    const files = e.dataTransfer?.files
    if (!files || !files.length) return
    if (key === 'main') handleMainImagePick(files)
    else handleColorImagePick(key, files)
  }

  function removeMainImage() {
    setDirty(true)
    if (mainImagePreview) URL.revokeObjectURL(mainImagePreview)
    setMainImageFile(null)
    setMainImagePreview(null)
    setMainImage(null)
  }

  function validate() {
    const next = {}
    if (!form.id.trim()) next.id = 'Required'
    if (!form.slug.trim()) next.slug = 'Required'
    if (!form.name.trim()) next.name = 'Required'
    const price = parseFloat(form.price)
    if (!form.price || isNaN(price) || price <= 0) next.price = 'Enter a price greater than 0'
    if (form.compareAt) {
      const compareAt = parseFloat(form.compareAt)
      if (isNaN(compareAt) || compareAt <= price) next.compareAt = 'Compare-at price must be higher than the price'
    }
    const namedColors = colors.filter(c => c.name.trim())
    if (namedColors.length === 0) next.colors = 'Add at least one color'
    const dupeNames = namedColors.map(c => c.name.trim().toLowerCase())
    if (new Set(dupeNames).size !== dupeNames.length) next.colors = 'Color names must be unique'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (saving) return
    if (!validate()) return
    setSaving(true)

    try {
      const categoryMeta = CATEGORIES.find(c => c.slug === form.category)
      const namedColors = colors.filter(c => c.name.trim())

      // Upload the main photo and every per-color photo together instead
      // of one at a time  only the ones that actually changed in this
      // session get re-uploaded, and running them concurrently instead
      // of awaiting each in sequence noticeably speeds up Save for a
      // product with several colors and several photos each, which is
      // exactly the case where the old one-by-one uploading felt
      // slowest. Promise.all keeps each color's photos, and the colors
      // themselves, in their original order regardless of which upload
      // happens to finish first.
      const [imageUrl, colorUploads] = await Promise.all([
        mainImageFile ? uploadProductImage(mainImageFile) : Promise.resolve(mainImage),
        Promise.all(namedColors.map(async c => ({
          key: c.key,
          name: c.name.trim(),
          hex: c.hex,
          // Index-aligned with c.images, so it can be used both to build
          // the DB row below and to write the uploaded URLs straight
          // back into this color's own images further down  filtering
          // out anything empty happens only for the DB row, never here,
          // so the alignment with c.images can't drift.
          images: await Promise.all(c.images.map(img => img.file ? uploadProductImage(img.file) : Promise.resolve(img.url)))
        })))
      ])
      const colorsMeta = colorUploads.map(({ key, ...meta }) => ({ ...meta, images: meta.images.filter(Boolean) }))

      // Commit the freshly uploaded URLs into state right away, before the
      // database write below. If that write fails (e.g. a duplicate ID 
      // easy to hit while iterating on a new product), the admin fixes
      // the field and hits Save again; without this, that retry would
      // silently re-upload every photo to storage a second time, since
      // mainImageFile/img.file were never cleared after the first,
      // already-successful upload.
      if (mainImageFile) {
        if (mainImagePreview) URL.revokeObjectURL(mainImagePreview)
        setMainImage(imageUrl)
        setMainImageFile(null)
        setMainImagePreview(null)
      }
      setColors(prev => prev.map(c => {
        const upload = colorUploads.find(u => u.key === c.key)
        if (!upload) return c
        return {
          ...c,
          images: c.images.map((img, i) => {
            if (!img.file) return img
            if (img.preview) URL.revokeObjectURL(img.preview)
            return { ...img, file: null, preview: null, url: upload.images[i] }
          })
        }
      }))

      const colorNames = colorsMeta.map(c => c.name)

      // Everything except stock goes through update_product, which never
      // touches the `variants` column at all  so this save can never
      // clobber a decrement a customer's order made while this page was
      // open. On a brand-new product there's no order that could
      // possibly race it yet, so its starting stock is passed through
      // once as the initial variants; on an existing product this is
      // ignored server-side and every cell is written individually below
      // instead, only for the cells that actually changed.
      const initialVariants = {}
      colorNames.forEach(name => {
        initialVariants[name] = {}
        SIZES.forEach(size => {
          initialVariants[name][size] = Math.max(0, parseInt(stock[name]?.[size], 10) || 0)
        })
      })

      const { error } = await supabase.rpc('update_product', {
        p_id: form.id.trim(),
        p_slug: form.slug.trim(),
        p_name: form.name.trim(),
        p_type: form.type,
        p_category: form.category,
        p_category_label: categoryMeta?.name || form.category,
        p_gender: form.gender.trim(),
        p_price: parseFloat(form.price),
        p_compare_at: form.compareAt ? parseFloat(form.compareAt) : null,
        p_badge: form.badge || null,
        p_rating: parseFloat(form.rating) || 5,
        p_reviews: parseInt(form.reviews, 10) || 0,
        p_featured: form.featured,
        p_best_seller: form.bestSeller,
        p_description: form.description.trim(),
        p_colors: colorNames,
        p_colors_meta: colorsMeta,
        p_image_url: imageUrl,
        // Fixed, not admin-configurable: every photo on the storefront is
        // always shown in full, never cropped (see the note on
        // productImages() in data/products.js). Still written (some
        // schemas have these as NOT NULL) but nothing reads them back.
        p_image_fit: 'contain',
        p_image_position: 'center',
        p_image_zoom: 100,
        p_initial_variants: initialVariants
      })

      if (error) {
        const friendly = error.code === '23505' || /already exists|duplicate key/i.test(error.message || '')
          ? 'That ID or slug is already used by another product  change it and try again.'
          : error.message
        setErrors({ form: friendly })
        setSaving(false)
        return
      }

      // Only for an existing product: write just the stock cells that
      // actually changed on this page, one at a time, so a color the
      // admin never touched keeps whatever value orders placed while
      // this page was open left it at.
      if (isEdit) {
        const ops = diffStockOps(stockAtLoadRef.current, stock, colorNames)
        const results = await Promise.all(ops.map(op =>
          supabase.rpc('adjust_product_stock', { p_id: form.id.trim(), p_color: op.color, p_size: op.size, p_new_qty: op.qty, p_expected_qty: op.expectedQty })
        ))
        const stockError = results.find(r => r.error)?.error
        if (stockError) {
          const friendly = /^stock_changed:/.test(stockError.message || '')
            ? "Someone else changed this product's stock while you were editing (probably a new order). Refresh the page and try again."
            : `Product details saved, but some stock numbers didn't save: ${stockError.message}`
          setErrors({ form: friendly })
          setSaving(false)
          return
        }
      }

      setDirty(false)
      await refreshProducts()
      navigate('/admin/products')
    } catch (err) {
      setErrors({ form: err?.message || 'Something went wrong while saving. Please try again.' })
      setSaving(false)
    }
  }

  if (loading) return <p style={{ color: 'var(--muted)' }}>Loading?</p>

  return (
    <>
      <div className="admin-header-row">
        <h1>{isEdit ? 'Edit Product' : 'Add Product'}</h1>
        <Link
          to="/admin/products"
          className="btn-line"
          onClick={e => { if (dirty && !window.confirm('Leave without saving? Your changes will be lost.')) e.preventDefault() }}
        >
          Back to Products
        </Link>
      </div>

      <form className="admin-form" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="p-name">Product Name</label>
          <input id="p-name" value={form.name} onChange={e => update('name', e.target.value)} />
          {errors.name && <div className="field-error">{errors.name}</div>}
        </div>

        <div className="field-grid-2">
          <div className="field">
            <label htmlFor="p-id">ID (unique, used internally)</label>
            <input id="p-id" value={form.id} disabled={idLocked && isEdit} onChange={e => updateId(e.target.value)} />
            {errors.id && <div className="field-error">{errors.id}</div>}
            {isEdit && <small style={{ color: 'var(--muted)', fontSize: 11 }}>Locked after creation.</small>}
          </div>
          <div className="field">
            <label htmlFor="p-slug">URL Slug</label>
            <input id="p-slug" value={form.slug} onChange={e => updateSlug(e.target.value)} />
            {errors.slug && <div className="field-error">{errors.slug}</div>}
          </div>
        </div>

        <div className="field-grid-2">
          <div className="field">
            <label htmlFor="p-category">Category</label>
            <select id="p-category" value={form.category} onChange={e => update('category', e.target.value)}>
              {CATEGORIES.map(c => <option key={c.slug} value={c.slug}>{c.name}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="p-type">Garment Type</label>
            <select id="p-type" value={form.type} onChange={e => update('type', e.target.value)}>
              {TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
        </div>

        <div className="field">
          <label htmlFor="p-gender">Gender / Fit Label</label>
          <input id="p-gender" value={form.gender} onChange={e => update('gender', e.target.value)} />
        </div>

        <div className="field-grid-2">
          <div className="field">
            <label htmlFor="p-price">Price (EGP)</label>
            <input id="p-price" type="number" step="0.01" min="0" value={form.price} onChange={e => update('price', e.target.value)} />
            {errors.price && <div className="field-error">{errors.price}</div>}
          </div>
          <div className="field">
            <label htmlFor="p-compareat">Compare-At Price (EGP, optional)</label>
            <input id="p-compareat" type="number" step="0.01" min="0" value={form.compareAt} onChange={e => update('compareAt', e.target.value)} />
            {errors.compareAt && <div className="field-error">{errors.compareAt}</div>}
          </div>
        </div>

        <div className="field-grid-2">
          <div className="field">
            <label htmlFor="p-badge">Badge</label>
            <select id="p-badge" value={form.badge} onChange={e => update('badge', e.target.value)}>
              {BADGES.map(b => <option key={b} value={b}>{b || 'None'}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="p-rating">Rating (0?5)</label>
            <input id="p-rating" type="number" step="0.1" min="0" max="5" value={form.rating} onChange={e => update('rating', e.target.value)} />
          </div>
        </div>

        <div className="admin-checkbox-row">
          <input type="checkbox" id="p-featured" checked={form.featured} onChange={e => update('featured', e.target.checked)} />
          <label htmlFor="p-featured" style={{ margin: 0 }}>Featured (shows in homepage collections)</label>
        </div>
        <div className="admin-checkbox-row">
          <input type="checkbox" id="p-bestseller" checked={form.bestSeller} onChange={e => update('bestSeller', e.target.checked)} />
          <label htmlFor="p-bestseller" style={{ margin: 0 }}>Best Seller (shows on homepage lineup)</label>
        </div>

        <div className="field">
          <label htmlFor="p-desc">Description</label>
          <textarea id="p-desc" rows="4" value={form.description} onChange={e => update('description', e.target.value)} maxLength={600} />
        </div>

        <div className="field">
          <label style={{ display: 'block', marginBottom: 10 }}>Main Product Photo</label>
          <small style={{ color: 'var(--muted)', fontSize: 11.5, display: 'block', marginBottom: 10 }}>
            Optional. If you don't upload a photo, the storefront shows the built-in illustration instead.
            Uploaded exactly as you provide it  never resized or re-compressed  so use the highest-quality
            photo you have.
          </small>
          <div className="admin-image-upload">
            {(mainImagePreview || mainImage) ? (
              <div className="admin-image-preview" style={{ maxWidth: 260 }}>
                <img src={mainImagePreview || mainImage} alt="Main product" style={{ width: '100%', height: 'auto', display: 'block' }} />
                <div className="admin-image-preview-actions">
                  <button type="button" onClick={removeMainImage}>Remove</button>
                </div>
              </div>
            ) : (
              <label
                className={`admin-image-dropzone ${dragOver === 'main' ? 'drag-active' : ''}`}
                onDragOver={e => { e.preventDefault(); setDragOver('main') }}
                onDragLeave={() => setDragOver(d => d === 'main' ? null : d)}
                onDrop={e => handleDrop(e, 'main')}
              >
                <span>Click to upload, or drag a photo here  JPG, PNG, or WEBP, up to 5MB</span>
                <input type="file" accept="image/*" onChange={e => handleMainImagePick(e.target.files)} hidden />
              </label>
            )}
          </div>
        </div>

        <div className="field">
          <label style={{ display: 'block', marginBottom: 4 }}>Colors, Photos &amp; Stock</label>
          <small style={{ color: 'var(--muted)', fontSize: 11.5, display: 'block', marginBottom: 14 }}>
            Name each color, pick its exact shade, and optionally upload a photo specific to that color  it'll
            override the main photo whenever a customer selects that color.
          </small>
          {errors.colors && <div className="field-error" style={{ marginBottom: 10 }}>{errors.colors}</div>}

          {colors.map((c) => (
            <div key={c.key} className="admin-color-card">
              <div className="admin-color-card-row">
                <input
                  type="color"
                  value={c.hex}
                  onChange={e => updateColor(c.key, 'hex', e.target.value)}
                  className="admin-color-picker"
                  aria-label="Color shade"
                />
                <input
                  type="text"
                  value={c.name}
                  onChange={e => updateColor(c.key, 'name', e.target.value)}
                  placeholder="Color name (e.g. Sunset Teal)"
                  className="admin-color-name-input"
                />
                <button type="button" className="admin-color-remove" onClick={() => removeColor(c.key)} aria-label="Remove color"></button>
              </div>

              <div className="admin-color-photos" style={{ marginTop: 10 }}>
                {c.images.map(img => (
                  <div key={img.key} className="admin-image-preview small" style={{ maxWidth: 200 }}>
                    <img src={img.preview || img.url} alt={c.name || 'Color photo'} style={{ width: '100%', height: 'auto', display: 'block' }} />
                    <div className="admin-image-preview-actions">
                      <button type="button" onClick={() => removeColorImage(c.key, img.key)}>Remove photo</button>
                    </div>
                  </div>
                ))}
                <label
                  className={`admin-image-dropzone small ${dragOver === c.key ? 'drag-active' : ''}`}
                  onDragOver={e => { e.preventDefault(); setDragOver(c.key) }}
                  onDragLeave={() => setDragOver(d => d === c.key ? null : d)}
                  onDrop={e => handleDrop(e, c.key)}
                >
                  <span>{c.images.length ? '+ Add another photo' : '+ Photo for this color (optional, up to 5MB each)'}</span>
                  <input type="file" accept="image/*" multiple onChange={e => handleColorImagePick(c.key, e.target.files)} hidden />
                </label>
              </div>

              {c.name.trim() && (
                <div className="admin-variant-grid">
                  <span className="vh"></span>
                  {SIZES.map(s => <span className="vh" key={s}>{s}</span>)}
                  <span></span>
                  {SIZES.map(s => (
                    <input
                      key={s}
                      type="number"
                      min="0"
                      value={stock[c.name.trim()]?.[s] ?? ''}
                      placeholder="0"
                      onChange={e => updateStock(c.name, s, e.target.value)}
                    />
                  ))}
                </div>
              )}
            </div>
          ))}

          <button type="button" className="btn-line" onClick={addColor} style={{ marginTop: 6 }}>+ Add Another Color</button>
        </div>

        <button className="btn btn-primary" disabled={saving} aria-busy={saving} style={{ marginTop: 20 }}>
          {saving ? 'Uploading photos & saving' : isEdit ? 'Save Changes' : 'Create Product'}
        </button>
        {saving && <small style={{ color: 'var(--muted)', fontSize: 11.5, display: 'block', marginTop: 8 }}>
          This can take a few seconds if you added new photos  please don't close this page.
        </small>}
        {errors.form && <div className="field-error" role="alert" style={{ marginTop: 12 }}>{errors.form}</div>}
      </form>
    </>
  )
}