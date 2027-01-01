// Put this in the Edge Function that sends the pushes
// (send-order-notification), next to its other helpers.
//
// Returns true when a push may be sent to this device right now.
export function isWithinReceiveHours(
  sub: { schedule_enabled?: boolean; receive_from?: string; receive_until?: string; tz?: string },
  now: Date = new Date()
): boolean {
  if (!sub.schedule_enabled) return true

  const toMin = (t: string) => {
    const [h, m] = t.split(':').map(Number)
    return h * 60 + (m || 0)
  }
  const from = toMin(sub.receive_from ?? '00:00')
  const until = toMin(sub.receive_until ?? '23:59')
  if (from === until) return true

  let local: string
  try {
    local = new Intl.DateTimeFormat('en-GB', {
      timeZone: sub.tz || 'Africa/Cairo',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).format(now)
  } catch {
    return true // unknown timezone → never block an alert because of it
  }
  const cur = toMin(local)

  // from < until  → same-day window (09:00 → 23:00)
  // from > until  → overnight window (20:00 → 06:00)
  return from < until ? cur >= from && cur <= until : cur >= from || cur <= until
}

// Where the function loops over subscriptions, filter them first:
//
//   const targets = subscriptions.filter(s => isWithinReceiveHours(s))
//   for (const sub of targets) { /* webpush.sendNotification(...) as before */ }
