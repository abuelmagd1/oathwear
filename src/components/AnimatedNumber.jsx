// Displays a number immediately, no count-up motion — used on the
// Statistics stat cards. A changed period or newly loaded data just
// shows the new figure directly instead of animating toward it.
export default function AnimatedNumber({ value, decimals = 0, suffix = '', prefix = '' }) {
  const display = Number(value) || 0
  return <>{prefix}{display.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}{suffix}</>
}
