import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useUI } from '../context/UIContext'
import { useSiteSettings } from '../context/SiteSettingsContext'
import { supabase } from '../lib/supabaseClient'
import { EditIcon } from './Icons'

// A piece of storefront copy that a signed-in admin can edit right where
// it appears on the page, instead of hunting for the matching field in
// /admin. Every override is stored the same way the announcement banner
// already is: one row in site_settings, keyed by `id`. Nothing else on
// the site needs to know an override exists — SiteSettingsContext just
// returns the override wherever `id` is looked up.
//
// `children`, if given, is the original styled/rich markup (e.g. the
// hero heading's two-line, italicized default) shown until an admin
// customizes it for the first time; `fallback` is the same content as
// plain text, used to seed the edit box and as what actually renders if
// no `children` is given at all. Once an admin saves an override, the
// rich `children` markup is retired in favor of their plain text — the
// popover says as much before they save.
//
// For anyone who isn't an admin with edit mode on, this renders to
// nothing more than the plain text/markup itself: no wrapper, no pencil,
// no extra DOM.
export default function EditableText({ id, fallback, as: Tag = 'span', multiline = false, className, children }) {
  const { isAdmin } = useAuth()
  const { editMode } = useUI()
  const { settings, refresh } = useSiteSettings()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  const overridden = Object.prototype.hasOwnProperty.call(settings, id) && !!settings[id]
  const displayed = overridden ? settings[id] : (children ?? fallback)

  if (!isAdmin || !editMode) {
    return <Tag className={className}>{displayed}</Tag>
  }

  async function save() {
    if (!draft.trim()) return
    setSaving(true)
    setSaveError('')
    const { error } = await supabase.from('site_settings').upsert({ key: id, value: draft, updated_at: new Date().toISOString() })
    setSaving(false)
    if (error) {
      setSaveError(error.message)
      return
    }
    setOpen(false)
    await refresh()
  }

  async function resetToDefault() {
    setSaving(true)
    setSaveError('')
    const { error } = await supabase.from('site_settings').delete().eq('key', id)
    setSaving(false)
    if (error) {
      setSaveError(error.message)
      return
    }
    setOpen(false)
    await refresh()
  }

  return (
    <Tag className={`${className || ''} editable-text`.trim()}>
      {displayed}
      <button
        type="button"
        className="editable-text-pencil"
        onClick={e => { e.preventDefault(); e.stopPropagation(); setDraft(overridden ? settings[id] : fallback); setSaveError(''); setOpen(true) }}
        aria-label="Edit this text"
      >
        <EditIcon />
      </button>
      {open && (
        <span className="editable-text-popover" onClick={e => { e.preventDefault(); e.stopPropagation() }}>
          {multiline ? (
            <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={3} autoFocus />
          ) : (
            <input value={draft} onChange={e => setDraft(e.target.value)} autoFocus />
          )}
          {children && !overridden && (
            <small>Saving replaces the styled text above with this as plain text.</small>
          )}
          {saveError && (
            <small style={{ color: 'var(--danger)' }}>Couldn't save: {saveError}</small>
          )}
          <span className="editable-text-actions">
            {overridden && <button type="button" onClick={resetToDefault} disabled={saving}>Reset</button>}
            <button type="button" onClick={() => setOpen(false)} disabled={saving}>Cancel</button>
            <button type="button" className="primary" onClick={save} disabled={saving || !draft.trim()}>{saving ? 'Saving…' : 'Save'}</button>
          </span>
        </span>
      )}
    </Tag>
  )
}

