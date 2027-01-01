import { useAuth } from '../context/AuthContext'
import { useUI } from '../context/UIContext'
import { EditIcon } from './Icons'

// Only ever rendered for a signed-in admin — every other visitor never
// sees this button, and never pays for it in the layout. Flipping it on
// is what makes every EditableText pencil on the storefront appear; it's
// off on every fresh page load, so an admin just browsing the live site
// normally never sees edit affordances they didn't ask for.
export default function EditModeToggle() {
  const { isAdmin } = useAuth()
  const { editMode, setEditMode } = useUI()

  if (!isAdmin) return null

  return (
    <button
      type="button"
      className={`edit-mode-toggle ${editMode ? 'on' : ''}`}
      onClick={() => setEditMode(v => !v)}
      aria-pressed={editMode}
    >
      <EditIcon />
      {editMode ? 'Editing site' : 'Edit site'}
    </button>
  )
}

