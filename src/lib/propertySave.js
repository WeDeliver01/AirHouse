import { toast } from 'react-hot-toast'
import { uploadPropertyPhoto } from './supabase'

const FIELD_LABELS = {
  developer_id: 'Developer',
  title: 'Title',
  slug: 'Slug',
  price_zar: 'Price',
  external_booking_url: 'Listing URL',
}

/**
 * Tell the user why Save did nothing. The field messages sit next to their
 * inputs, often far above the Save button and the photos, so on their own
 * they are easy to miss and Save looks broken.
 */
export const announceInvalidFields = (errors) => {
  const names = Object.keys(errors || {}).map((k) => FIELD_LABELS[k] || k)
  if (names.length === 0) return
  toast.error(`Please fix: ${names.join(', ')}`)
  // Let React render the messages first, then bring the first one into view.
  setTimeout(() => {
    if (typeof document === 'undefined') return
    const el = document.querySelector('.input-error, select.border-red-500')
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    el.focus?.({ preventScroll: true })
  }, 0)
}

/**
 * Upload every photo still waiting to be uploaded (isNew), one result per
 * photo, so one failure does not lose the others.
 *
 * Returns the photo list with each uploaded photo replaced by its stored URL
 * (so a later retry does not upload it twice) and the ones that failed left
 * pending, plus a description of each failure.
 */
export const uploadPendingPhotos = async ({
  ownerId, propertyId, photos, upload = uploadPropertyPhoto,
}) => {
  const results = await Promise.allSettled(
    photos.map((p) => (p.isNew && p.file ? upload(ownerId, propertyId, p.file) : null)),
  )

  const failed = []
  const next = photos.map((p, i) => {
    if (!(p.isNew && p.file)) return p
    const result = results[i]
    if (result.status === 'fulfilled' && result.value?.url) {
      try { URL.revokeObjectURL(p.url) } catch { /* not a blob URL */ }
      return { url: result.value.url }
    }
    failed.push({
      name: p.file.name,
      reason: result.reason?.message || 'Upload failed',
    })
    return p
  })

  return { photos: next, failed }
}

/** The URLs to store, in the user's order, leaving out anything not uploaded. */
export const storedPhotoUrls = (photos) => photos.filter((p) => !p.isNew && p.url).map((p) => p.url)

export const describeFailedUploads = (failed) => {
  const n = failed.length
  const names = failed.map((f) => f.name).join(', ')
  const reason = failed[0]?.reason ? ` (${failed[0].reason})` : ''
  return `Saved, but ${n} photo${n === 1 ? '' : 's'} did not upload: ${names}${reason}. Press Save to try again.`
}
