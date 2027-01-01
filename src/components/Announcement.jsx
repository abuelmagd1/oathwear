import EditableText from './EditableText'

const DEFAULT_TEXT = 'New Collection — Built for the Shift.'

export default function Announcement() {
  return (
    <div className="announce">
      <EditableText id="announcement_text" fallback={DEFAULT_TEXT} as="span" />
    </div>
  )
}

