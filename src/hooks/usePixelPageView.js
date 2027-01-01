import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useSiteSettings } from '../context/SiteSettingsContext'
import { trackPageView, setInternalTraffic, configurePixel, parseMarketingSettings } from '../lib/pixel'

// The site is a single-page app, so the pixel's built-in PageView only
// fires on the very first load. This sends one once the session check has
// finished, and again on every route change.
//
// It waits for the auth check on purpose: if the visitor turns out to be the
// store admin, this device is flagged as internal traffic BEFORE the first
// PageView would have been sent, so the owner's own visits never reach Meta.
// A 3-second timeout makes sure a slow auth check can never silence tracking.
export function usePixelPageView() {
  const { pathname } = useLocation()
  const { isAdmin, loading } = useAuth()
  const { settings, loading: settingsLoading } = useSiteSettings()
  const [authWaitedOut, setAuthWaitedOut] = useState(false)
  const lastTracked = useRef(null)
  const marketingRaw = settings?.marketing

  useEffect(() => {
    const t = setTimeout(() => setAuthWaitedOut(true), 3000)
    return () => clearTimeout(t)
  }, [])

  // Admin-controlled switches (pause tracking, Purchase timing).
  useEffect(() => {
    if (settingsLoading) return
    configurePixel(parseMarketingSettings(marketingRaw))
  }, [settingsLoading, marketingRaw])

  useEffect(() => {
    if (isAdmin) setInternalTraffic(true)
  }, [isAdmin])

  useEffect(() => {
    if (loading && !authWaitedOut) return
    // One PageView per page, even if this effect re-runs for another reason.
    if (lastTracked.current === pathname) return
    lastTracked.current = pathname
    trackPageView()
  }, [pathname, loading, authWaitedOut])
}
