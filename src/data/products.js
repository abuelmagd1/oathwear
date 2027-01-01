export const COLORS = {
  Black: '#1C1D21',
  Ganzari: '#254559'
}

export const SIZES = ['L', 'XL', '2XL']

export const CATEGORIES = [
  { slug: 'men', name: "Men's Sets" },
  { slug: 'women', name: "Women's Sets" }
]

function mkVariants(colorNames, pattern) {
  const v = {}
  colorNames.forEach((c, i) => {
    const sizes = {}
    SIZES.forEach((s, j) => { sizes[s] = pattern[(i + j) % pattern.length] })
    v[c] = sizes
  })
  return v
}

export const FALLBACK_PRODUCTS = [
  {
    id: 'oath-set-men',
    slug: 'oath-essential-set-mens',
    name: 'OATH Essential Set',
    type: 'set',
    category: 'men',
    categoryLabel: "Men's Sets",
    gender: "Men's Scrubs",
    price: 112,
    compareAt: null,
    badge: 'BEST SELLER',
    rating: 4.9,
    reviews: 284,
    featured: true,
    bestSeller: true,
    desc: 'Our signature men\'s set — a stand-collar snap top with a reinforced chest pocket and matched cargo-pocket pants, cut from the same run so color and fit are always right together.',
    colors: ['Black', 'Ganzari'],
    variants: mkVariants(['Black', 'Ganzari'], [14, 9, 3])
  },
  {
    id: 'oath-set-women-essential',
    slug: 'oath-essential-set-womens',
    name: "OATH Essential Set",
    type: 'set',
    category: 'women',
    categoryLabel: "Women's Sets",
    gender: "Women's Scrubs",
    price: 112,
    compareAt: null,
    badge: 'BEST SELLER',
    rating: 4.8,
    reviews: 356,
    featured: true,
    bestSeller: true,
    desc: 'A women\'s-cut stand-collar top with princess seaming and a matched straight-leg pant, built as one system for a consistently clean silhouette.',
    colors: ['Black', 'Ganzari'],
    variants: mkVariants(['Black', 'Ganzari'], [11, 6, 2])
  },
  {
    id: 'oath-set-women-flex',
    slug: 'oath-flex-set-womens',
    name: 'OATH Flex Set',
    type: 'set',
    category: 'women',
    categoryLabel: "Women's Sets",
    gender: "Women's Scrubs",
    price: 118,
    compareAt: 132,
    badge: 'SALE',
    rating: 4.7,
    reviews: 129,
    featured: true,
    bestSeller: false,
    desc: 'A two-way stretch women\'s set with a jogger-fit pant and a close-fit top, built for full range of motion through a demanding shift.',
    colors: ['Black', 'Ganzari'],
    variants: mkVariants(['Black', 'Ganzari'], [5, 8, 1])
  }
]

export function mapDbProduct(row) {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    type: row.type,
    category: row.category,
    categoryLabel: row.category_label,
    gender: row.gender,
    price: Number(row.price),
    compareAt: row.compare_at != null ? Number(row.compare_at) : null,
    badge: row.badge,
    rating: Number(row.rating),
    reviews: row.reviews,
    featured: row.featured,
    bestSeller: row.best_seller,
    desc: row.description,
    colors: row.colors,
    variants: row.variants,
    imageUrl: row.image_url || null,
    imageFit: row.image_fit || 'cover',
    imagePosition: row.image_position || 'center',
    imageZoom: row.image_zoom || 100,
    colorsMeta: Array.isArray(row.colors_meta) ? row.colors_meta : [],
    // Needed for an actual "Newest" sort on the Shop page — without it,
    // "Newest" had nothing real to sort by and fell back to grouping by
    // the admin-set marketing "NEW" badge instead, which isn't the same
    // thing (an old product can carry that badge; a genuinely new one
    // might not have it yet).
    createdAt: row.created_at || null
  }
}

// A color's hex is normally whatever the admin set for that product
// (colorsMeta) — that's what lets an admin add brand-new colors that
// aren't in the small built-in palette below. The built-in COLORS map is
// only a fallback for the original demo products, which predate that
// feature and don't carry their own colorsMeta yet.
export function colorHex(product, name) {
  const meta = product?.colorsMeta?.find(c => c.name?.trim() === name?.trim())
  if (meta?.hex) return meta.hex
  return COLORS[name] || '#8B8F94'
}

// A color's photo URLs, in the order the admin arranged them. Reads the
// current `images` array; falls back to the older single `image` field so
// products saved before multi-photo support still work without a data
// migration.
function colorImageUrls(meta) {
  if (Array.isArray(meta?.images) && meta.images.length) return meta.images.filter(Boolean)
  if (meta?.image) return [meta.image]
  return []
}

// A per-color photo the admin uploaded for this specific color, if any
// (the first one, for callers that only ever show a single preview).
export function colorImage(product, name) {
  const meta = product?.colorsMeta?.find(c => c.name?.trim() === name?.trim())
  return colorImageUrls(meta)[0] || null
}

// Every photo the admin uploaded for this specific color. Every photo on
// the storefront is always shown in full (see .natural-photo-frame img's
// object-fit:contain in index.css) — there is no per-photo fit/position/
// zoom setting, deliberately: an earlier version stored those fields but
// no admin UI ever exposed them and the display components ignored them
// anyway, which is how product photos ended up silently cropped
// (object-fit:cover) with no way to fix it. Simpler and safer to just
// never crop anything. Empty array if the admin hasn't uploaded a
// color-specific photo (the caller should fall back to the product's
// main photo, then the vector illustration).
export function productImages(product, name) {
  const meta = product?.colorsMeta?.find(c => c.name?.trim() === name?.trim())
  const urls = colorImageUrls(meta)
  if (urls.length) return urls.map(url => ({ url }))
  if (product?.imageUrl) return [{ url: product.imageUrl }]
  return []
}

// Every photo attached to this product across every color, plus its main
// photo, in one deduped list. Used where the display shouldn't be locked
// to a single selected color  e.g. a product card that keeps rotating
// through all of a product's real photos regardless of which color swatch
// is being hovered.
export function allProductImages(product) {
  const seen = new Set()
  const out = []
  if (product?.imageUrl && !seen.has(product.imageUrl)) {
    seen.add(product.imageUrl)
    out.push({ url: product.imageUrl })
  }
  ;(product?.colorsMeta || []).forEach(meta => {
    colorImageUrls(meta).forEach(url => {
      if (!seen.has(url)) {
        seen.add(url)
        out.push({ url })
      }
    })
  })
  return out
}

// The display info for a product in a given color: that color's own first
// photo if the admin uploaded one, else the product's main photo, else
// null (meaning: fall back to the vector illustration). Use
// productImages() instead when the caller can show more than one photo.
export function productImageMeta(product, name) {
  return productImages(product, name)[0] || null
}

// The one place that decides "is this product discounted, and by how
// much" — derived straight from the two prices the admin already sets
// (Price and Compare-At Price), so the percentage can never drift out of
// sync with the actual prices the way a separately-typed number could.
export function discountPercent(product) {
  const price = Number(product?.price)
  const compareAt = Number(product?.compareAt)
  if (!compareAt || !price || compareAt <= price) return null
  return Math.round((1 - price / compareAt) * 100)
}


export function stockFor(product, color, size) {
  const v = product.variants[color]
  return v ? (v[size] ?? 0) : 0
}

export function stockLabel(n) {
  if (n <= 0) return { text: 'Out of stock', cls: 'out' }
  if (n <= 4) return { text: `Low stock — ${n} left`, cls: 'low' }
  return { text: 'In stock', cls: '' }
}

export function findProductBySlug(products, slug) {
  return products.find(p => p.slug === slug)
}

export function findProductById(products, id) {
  return products.find(p => p.id === id)
}

export function isValidVariant(products, id, color, size) {
  const product = findProductById(products, id)
  if (!product) return false
  if (!product.colors.includes(color)) return false
  if (!SIZES.includes(size)) return false
  return true
}

export const FAQS = [
  { cat: 'Sizing', q: 'What sizes are available?', a: 'OATH sets are available in L, XL, and 2XL. Check the size chart on any product page for exact measurements.' },
  { cat: 'Sizing', q: "What if I'm between sizes?", a: 'Our fits run true to size. If you\'re between L and XL, we generally recommend sizing up for a more relaxed fit through the shift.' },
  { cat: 'Fabric', q: 'What fabric are the sets made from?', a: 'A two-way stretch poplin blend — breathable, colorfast, and built to hold shape after repeated washing.' },
  { cat: 'Fabric', q: 'How should I wash them?', a: 'Machine wash cold with like colors and tumble dry on low. Avoid bleach and high heat, which shorten the life of the stretch fibers.' },
  { cat: 'Products', q: 'Can I buy the top or pants separately?', a: 'Not currently — OATH sets are sold as a complete top-and-pant set so color and fit are always matched.' },
  { cat: 'Products', q: 'What colors are available?', a: 'Black and Ganzari, across every set.' },
  { cat: 'Orders', q: 'How long does shipping take?', a: 'Standard orders ship within 1–2 business days. Delivery windows vary by destination and are shown at checkout.' },
  { cat: 'Orders', q: 'What is the return policy?', a: 'Unworn items with tags attached can be returned within 30 days of delivery. Exchanges for a different size are always free.' },
  { cat: 'Stock', q: 'A size is out of stock — what now?', a: 'Use Notify Me on the product page. We\'ll follow up if this exact color and size restocks.' }
]

export const REVIEWS = [
  { rating: 5, text: 'The fit held up through three back-to-back twelve-hour shifts without losing shape.', name: 'J. Alvarez', role: 'RN, Emergency Dept.' },
  { rating: 5, text: 'First set I\'ve owned where the pockets actually fit my shears without bulging.', name: 'M. Okafor', role: 'Dental Hygienist' },
  { rating: 4, text: 'Fabric is genuinely stretchy through the shoulders. Sizing runs true.', name: 'D. Chen', role: 'Pharmacist' }
]