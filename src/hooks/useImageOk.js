import { useEffect, useState } from 'react'

// Used everywhere a real uploaded photo might replace an SVG
// illustration. Two things are tracked, not one:
//
// - `ok`: false if the photo's URL ever fails to load (the file was
//   deleted from storage, the URL is stale, a transient network error),
//   so the caller can fall back to the illustration instead of leaving
//   a blank gap where the photo should be.
// - `loaded`: true only once the photo has actually finished
//   downloading AND been fully decoded, ready to paint at zero cost.
//   Callers should keep showing the illustration/skeleton while this is
//   false, instead of mounting an <img> the instant the URL is known and
//   leaving a blank/background-colored gap on screen.
//
//   `onload` alone isn't enough here: it only means the bytes have
//   arrived, not that the browser has finished decoding the bitmap. For
//   larger photos, decoding can be deferred until the image is actually
//   inserted into the page and needs to paint — which is exactly the
//   moment a caller swaps away from its skeleton, so that decode work
//   shows up as a brief flash of the container's background color right
//   as the "real" photo appears. Calling `decode()` here and waiting for
//   it forces that work to happen off-DOM, before `loaded` ever flips
//   true, so the swap a caller makes afterwards is a plain repaint with
//   nothing left to compute.
//
// Resets automatically whenever the url itself changes, so switching to
// a different product/color always gets a fresh attempt.
export function useImageOk(url) {
  const [state, setState] = useState(() => ({ url, ok: true, loaded: false }))

  useEffect(() => {
    setState({ url, ok: true, loaded: false })
    if (!url) return
    let cancelled = false
    const img = new window.Image()
    const markLoaded = () => { if (!cancelled) setState(s => (s.url === url ? { ...s, loaded: true } : s)) }
    img.onload = () => {
      // decode() can reject on some browsers/formats for reasons that
      // have nothing to do with the image being genuinely broken (e.g.
      // it's unsupported for this response) — onload already succeeded,
      // so treat any decode() failure as "good enough" rather than
      // routing it to onerror and losing a perfectly good photo.
      if (img.decode) img.decode().then(markLoaded).catch(markLoaded)
      else markLoaded()
    }
    img.onerror = () => { if (!cancelled) setState(s => (s.url === url ? { ...s, ok: false } : s)) }
    img.src = url
    return () => { cancelled = true; img.onload = null; img.onerror = null }
  }, [url])

  const ok = state.url === url ? state.ok : true
  const loaded = state.url === url ? state.loaded : false
  return [ok, loaded, () => setState(s => ({ ...s, ok: false }))]
}

