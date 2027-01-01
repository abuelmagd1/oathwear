import { useUI } from '../context/UIContext'

export default function Toast() {
  const { toast } = useUI()
  return (
    <div className={`toast ${toast.show ? 'show' : ''}`} role="status" aria-live="polite">
      {toast.message}
    </div>
  )
}
