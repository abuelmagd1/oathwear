import { useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import { ensurePushSubscription } from '../lib/push'

// Renders nothing. Whenever a signed-in admin opens ANY page of the site,
// this quietly restores push notifications on this browser if the browser
// lost the subscription but the permission is still granted — so nobody
// has to press "Get notified" again. It never shows a permission prompt
// and never re-enables notifications an admin turned off on purpose.
export default function PushKeepAlive() {
  const { user, isAdmin } = useAuth()

  useEffect(() => {
    if (!user || !isAdmin) return
    ensurePushSubscription(user.id).catch(err => {
      console.warn('[OATHWEAR] push keep-alive failed:', err)
    })
  }, [user?.id, isAdmin])

  return null
}
