# UI/UX Reference Implementation — Changelog (v2)

Updated per your last round of feedback:

## 1. Google Sign-In — removed entirely
No more "Continue with Google" button, no `signInWithGoogle` in
AuthContext, no "OR" divider. Login/Register are back to email+password
only, with the same split-screen layout otherwise. Removed the now-unused
`.btn-google`/`.auth-or` CSS.

## 2. "Our fabric" — real dedicated page built
`src/pages/FabricPage.jsx`, routed at `/fabric`, following the exact same
pattern as the existing About page (numbered sections, admin-editable
text/images via the same `EditableText`/`getImageMeta` system, "Back"
button, breadcrumb). Content: fabric/finish/wash-testing, written in the
same voice as the existing About-page copy (reused the wash-testing point
already on the About page). Footer's "Our fabric" link now points to
`/fabric` instead of the `/about#fabric` placeholder.

## 3. Leave-Review labels — fixed
Restored "(optional)" on the Name and Review field labels — they're
genuinely optional in validation, so the labels now say so again.

---

Everything else from the previous round stands: Footer's 4-column nav
(founder/dev credit removed), the `/shop?sort=Newest` "New collection"
link using the existing NEW-badge field, the mojibake (`�`) bug fixes,
and the Login/Register/LeaveReview split-screen layouts.

## Verification
- All 90 `.jsx`/`.js` files pass an esbuild syntax check.
- `index.css` parses cleanly (esbuild CSS parser) and braces balance.
- Every CSS class referenced in changed/new JSX confirmed present in the
  stylesheet.
- **Still not done: an actual `npm run dev`/`npm run build`** — no
  network access in this sandbox to install dependencies. Run both
  before deploying.

## Backend
Still fully untouched — no schema/table/RLS/query changes, no renamed
fields. No OAuth call remains in the code at all now.

## Remaining open items
None that need your input right now. If you want different photos for
the Login/Register/Review visual side (currently all reuse the site's
existing hero image), or want real content/photos in the new Fabric
page's admin-editable slots (`fabric_01`/`fabric_02`/`fabric_03`), those
are just content — do them from the admin panel like the rest of the
site's editable text/images, or tell me exactly what you want and I'll
wire in different fallback copy.
