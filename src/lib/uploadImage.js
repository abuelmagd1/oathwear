import { supabase } from './supabaseClient'

export const BUCKET = 'product-images'
const MAX_BYTES = 5 * 1024 * 1024 // 5MB — generous for product photography, small enough to keep pages fast
// Long enough on the display side for any product photo (this site never
// shows one larger than the hero, which is well under this), so shrinking
// down to this before upload only ever discards resolution nobody could
// see anyway.
const MAX_DIMENSION = 1600
const WEBP_QUALITY = 0.85
const JPEG_QUALITY = 0.85

// Review photos are shown as tiles in the review cards and, when tapped, on a
// phone-sized screen in the viewer (PhotoLightbox) — so they don't need to be
// big. They are deliberately kept small because Supabase's free plan limits
// both Storage space and monthly download traffic (egress), and every review
// photo is downloaded by every visitor who sees that review.
//   - longest side 720px (fine on a phone, sharp enough for a tile)
//   - WebP at 0.6
//   - and a hard target of ~100KB per photo: if a photo is still bigger after
//     that, the quality and then the size are lowered step by step until it fits.
const REVIEW_MAX_DIMENSION = 720
const REVIEW_WEBP_QUALITY = 0.6
const REVIEW_JPEG_QUALITY = 0.6
const REVIEW_TARGET_BYTES = 100 * 1024
const MIN_QUALITY = 0.4

// Shared with the admin Recompress page, so old review photos are shrunk with
// exactly the same rules as new ones.
export const REVIEW_COMPRESS_OPTIONS = {
  maxDimension: REVIEW_MAX_DIMENSION,
  webpQuality: REVIEW_WEBP_QUALITY,
  jpegQuality: REVIEW_JPEG_QUALITY,
  targetBytes: REVIEW_TARGET_BYTES
}

// Shared so the UI can reject a bad file the instant it's picked, using the
// exact same rule the upload itself enforces — no risk of the two drifting
// apart and confusing someone with an error only at save time.
export function validateImageFile(file) {
  if (!file.type?.startsWith('image/')) {
    throw new Error(`"${file.name}" isn't an image file. Please choose a JPG, PNG, or WEBP.`)
  }
  if (file.size > MAX_BYTES) {
    throw new Error(`"${file.name}" is ${(file.size / (1024 * 1024)).toFixed(1)}MB — please use an image under 5MB.`)
  }
}

// Downscales and re-compresses a photo entirely in the browser before it
// ever reaches Supabase Storage. A modern phone photo easily runs 3-8MB at
// full resolution — every visitor who views that product then downloads
// that same multi-MB file, even in a card that displays it at a few
// hundred pixels wide, which is what actually exhausts a project's egress
// quota. Re-encoding here means every future page view of this photo
// (product cards, the gallery, search results — all of it) costs a
// fraction of the bandwidth, permanently, for one one-time cost paid once
// at upload. Falls back to the original file untouched if anything about
// this fails (an unusual format the canvas can't decode, a browser
// without OffscreenCanvas support, etc.) rather than blocking the upload.
//
// WebP first, not JPEG: at the same visual quality it comes out roughly
// 25-35% smaller, so this isn't a size-vs-quality tradeoff — it's a
// straight upgrade on both. Falls back to JPEG only if the browser's
// canvas can't produce WebP at all (essentially only very old browsers,
// and only for this one admin-only upload flow — it never affects what
// visitors' browsers receive, since that's just an <img> tag either way).
//
// maxDimension/webpQuality/jpegQuality are overridable per call site
// (see uploadReviewImage below) — product photography and casual review
// snapshots warrant very different size/quality tradeoffs.
export async function compressImage(file, { maxDimension = MAX_DIMENSION, webpQuality = WEBP_QUALITY, jpegQuality = JPEG_QUALITY, targetBytes = 0 } = {}) {
  try {
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') return file

    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height))
    let width = Math.round(bitmap.width * scale)
    let height = Math.round(bitmap.height * scale)

    // One encode at a given size + quality. WebP first; some very old browsers
    // silently return a PNG (or nothing) instead of honoring 'image/webp' —
    // detect that and fall back explicitly rather than accidentally uploading
    // an uncompressed PNG.
    const encode = async (w, h, webpQ, jpegQ) => {
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h)
      let blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', webpQ))
      let ext = 'webp'
      if (!blob || blob.type !== 'image/webp') {
        blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', jpegQ))
        ext = 'jpg'
      }
      return { blob, ext }
    }

    let webpQ = webpQuality
    let jpegQ = jpegQuality
    let result = await encode(width, height, webpQ, jpegQ)

    // Optional size target (used for review photos): still too big? First lower
    // the quality (down to a floor where artifacts would start to show), then
    // shrink the picture a little, and try again — a handful of attempts at most.
    if (targetBytes && result.blob) {
      for (let attempt = 0; attempt < 6 && result.blob && result.blob.size > targetBytes; attempt++) {
        if (webpQ > MIN_QUALITY) {
          webpQ = Math.max(MIN_QUALITY, webpQ - 0.1)
          jpegQ = Math.max(MIN_QUALITY, jpegQ - 0.1)
        } else {
          width = Math.round(width * 0.85)
          height = Math.round(height * 0.85)
        }
        result = await encode(width, height, webpQ, jpegQ)
      }
    }
    bitmap.close?.()

    const { blob, ext: newExt } = result
    if (!blob) return file

    // Only worth it if it actually shrank the file — a small, already-
    // optimized source image can occasionally come back slightly larger
    // after re-encoding, so keep the original in that case.
    if (blob.size >= file.size) return file

    const newName = file.name.replace(/\.[^.]+$/, '') + '.' + newExt
    return new File([blob], newName, { type: blob.type })
  } catch {
    return file
  }
}

// Uploads an image file to the public product-images bucket and returns its
// public URL. Only succeeds for signed-in admins — enforced server-side by
// the storage RLS policies in supabase/schema.sql, not by anything here.
export async function uploadProductImage(file) {
  if (!file) return null
  validateImageFile(file)

  const optimized = await compressImage(file)

  const ext = (optimized.name.split('.').pop() || 'jpg').toLowerCase()
  const path = `${crypto.randomUUID()}.${ext}`

  const { error } = await supabase.storage.from(BUCKET).upload(path, optimized, {
    // A full year, not an hour — every upload gets a brand-new random
    // filename (see `path` above), so a cached URL can never go stale:
    // the only way a photo's URL changes is a fresh upload creating a
    // fresh filename. Repeat visitors then re-download nothing, which is
    // free egress savings on top of the compression above.
    cacheControl: '31536000',
    upsert: false,
    contentType: optimized.type || undefined
  })
  if (error) throw error

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path)
  return data.publicUrl
}

// Review photos: same compress/validate pipeline, but a separate public
// bucket — unlike product-images, anyone submitting a review can upload
// here (enforced by the storage policy on 'review-images', not by
// anything in this function).
export const REVIEW_BUCKET = 'review-images'

export async function uploadReviewImage(file) {
  if (!file) return null
  validateImageFile(file)

  const optimized = await compressImage(file, REVIEW_COMPRESS_OPTIONS)

  const ext = (optimized.name.split('.').pop() || 'jpg').toLowerCase()
  const path = `${crypto.randomUUID()}.${ext}`

  const { error } = await supabase.storage.from(REVIEW_BUCKET).upload(path, optimized, {
    cacheControl: '31536000',
    upsert: false,
    contentType: optimized.type || undefined
  })
  if (error) throw error

  const { data } = supabase.storage.from(REVIEW_BUCKET).getPublicUrl(path)
  return data.publicUrl
}
