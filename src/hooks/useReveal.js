import { useEffect, useRef, useState } from 'react'

// Returns [ref, isVisible]. Attach ref to any element; add a "reveal" class
// (or reveal-l / reveal-r / reveal-scale) in JSX, then toggle "in" via isVisible.
export function useReveal(threshold = 0.15) {
  const ref = useRef(null)
  const [inView, setInView] = useState(false)

  useEffect(() => {
    const node = ref.current
    if (!node) return
    // Graceful degradation: on the rare browser without IntersectionObserver,
    // show the content immediately rather than leaving it permanently
    // hidden behind the .reveal CSS class with no way to trigger ".in".
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true)
      return
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setInView(true)
            io.unobserve(entry.target)
          }
        })
      },
      { threshold }
    )
    io.observe(node)
    return () => io.disconnect()
  }, [threshold])

  return [ref, inView]
}
