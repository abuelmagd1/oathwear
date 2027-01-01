// A plain shimmering box — no icon, no illustration. Used only while a
// photo is confirmed to exist and is genuinely still downloading, so
// nothing that looks like "finished" content (real photo or the Garment
// illustration) flashes on screen before the real photo is ready.
export default function ImageSkeleton() {
  return <div className="natural-photo-frame img-skeleton" aria-hidden="true" />
}
