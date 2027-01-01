import { Component } from 'react'

// A render error anywhere in the tree currently unmounts the entire app
// with no user-facing explanation — a blank screen is the worst possible
// failure state. This is the single top-level safety net for that.

// After every deploy, Vite's built JS/CSS files get new hashed names.
// Admin pages are lazy-loaded (see App.jsx), so a browser tab that was
// open before the latest deploy — or one that still has an old
// service-worker cache — can try to fetch a chunk file that no longer
// exists on the server. That failure surfaces as a render error (React
// throws it while resolving the lazy import), which used to land here
// and show a dead-end "Something went wrong" screen even though the fix
// is simply "load the current page". We detect that specific error and
// recover with a single automatic reload instead of asking the user to
// do it themselves.
const RELOAD_FLAG = 'ow_chunk_reload'

function isChunkLoadError(error) {
  const msg = String(error?.message || '')
  return /Failed to fetch dynamically imported module|Loading chunk|error loading dynamically imported module|Importing a module script failed/i.test(msg)
}

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error, info) {
    // Developer-facing detail stays in the console; the user only ever
    // sees the friendly recovery screen below (or, for a stale-chunk
    // error, no screen at all — just a silent reload).
    console.error('OATHWEAR crashed:', error, info)

    if (isChunkLoadError(error) && !sessionStorage.getItem(RELOAD_FLAG)) {
      // Set the flag BEFORE reloading, and only ever act on it once per
      // session: if the reload lands on the same error again, this is a
      // real bug, not a stale chunk, and we fall through to the normal
      // recovery screen instead of reload-looping forever.
      sessionStorage.setItem(RELOAD_FLAG, '1')
      window.location.reload()
    }
  }

  handleReload = () => {
    this.setState({ hasError: false })
    window.location.href = '/'
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center',
          justifyContent: 'center', textAlign: 'center', padding: 40, background: 'var(--bg)', color: 'var(--foreground)'
        }}>
          <h1 style={{ fontFamily: 'Georgia, serif', fontSize: 32, marginBottom: 14 }}>Something went wrong.</h1>
          <p style={{ color: 'var(--muted)', maxWidth: 420, marginBottom: 28, lineHeight: 1.6 }}>
            We hit an unexpected error loading this page. Your cart and wishlist are safe — try heading back to the homepage.
          </p>
          <button
            onClick={this.handleReload}
            style={{
              fontFamily: 'monospace', fontSize: 12, letterSpacing: '.08em', textTransform: 'uppercase',
              padding: '15px 30px', background: 'var(--foreground)', color: 'var(--bg)', border: 'none', cursor: 'pointer'
            }}
          >
            Back to Home
          </button>
        </div>
      )
    }
    return this.props.children
  }
}