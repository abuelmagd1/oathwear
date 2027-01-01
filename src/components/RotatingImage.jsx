import { useEffect, useRef, useState } from 'react'

// Cycles through a list of photos. Two things used to make this feel
// slow and animated even after transitions were turned off elsewhere:
//
// 1. Every rotation mounted a BRAND NEW <img src=...> element the
//    browser had never fetched before, so each swap kicked off a fresh
//    network request — on a slow connection, that's a visible delay
//    before anything shows, which is exactly what "images take time to
//    appear" was describing. Preloading every photo in the set up front
//    means by the time the timer swaps to it, the browser already has it
//    decoded and cached — changing which one is displayed is then just
//    a repaint, not a fetch.
// 2. The old version kept the outgoing and incoming photo stacked on
//    top of each other and cross-faded between them over time, which is
//    motion no CSS override can fully undo without fighting the
//    component's own JS-driven layering. This version renders exactly
//    one <img> and swaps its src directly — there's nothing to
//    transition, so a swap is a plain, silent, instant replacement.
//
// Until a photo is confirmed loaded (or confirmed to not exist at all),
// this always renders `fallback` — the permanent illustration — rather
// than any kind of placeholder/skeleton box. That's a deliberate,
// repeated choice: an empty shimmering box reads as "something is
// broken" the moment it appears anywhere on the site, whereas the
// illustration already looks like finished content and the swap to a
// real photo (once it's ready) is the same silent, instant replacement
// described above — never a loading state a visitor can actually see.
export default function RotatingImage({ photos = [], interval = 5000, alt = '', fallback = null, priority = false }) {
  const [index, setIndex] = useState(0)
  const [failedUrls, setFailedUrls] = useState(() => new Set())
  const [loadedUrls, setLoadedUrls] = useState(() => new Set())
  const preloadedRef = useRef(new Set())

  const usablePhotos = photos.filter(p => !failedUrls.has(p.url))
  const urlKey = usablePhotos.map(p => p.url).join('|')

  useEffect(() => {
    setIndex(i => (usablePhotos.length ? i % usablePhotos.length : 0))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usablePhotos.length])

  useEffect(() => {
    usablePhotos.forEach(p => {
      if (preloadedRef.current.has(p.url)) return
      preloadedRef.current.add(p.url)
      const img = new window.Image()
      const markLoaded = () => setLoadedUrls(prev => (prev.has(p.url) ? prev : new Set(prev).add(p.url)))
      img.onload = () => {
        // decode() first, not just onload — otherwise the decode cost
        // shows up as a flash right when this photo is swapped in,
        // instead of finishing quietly while it's still preloading.
        if (img.decode) img.decode().then(markLoaded).catch(markLoaded)
        else markLoaded()
      }
      img.onerror = () => setFailedUrls(prev => (prev.has(p.url) ? prev : new Set(prev).add(p.url)))
      img.src = p.url
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlKey])

  useEffect(() => {
    if (usablePhotos.length <= 1) return
    const id = setInterval(() => setIndex(i => (i + 1) % usablePhotos.length), interval)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usablePhotos.length, interval])

  const current = usablePhotos[index]

  if (!current || !loadedUrls.has(current.url)) return fallback

  return (
    <div className="natural-photo-frame">
      <img
        src={current.url}
        alt={alt}
        fetchpriority={priority ? 'high' : undefined}
        onError={() => setFailedUrls(prev => new Set(prev).add(current.url))}
      />
    </div>
  )
}