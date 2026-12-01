/**
 * Sending a visitor on to a short-term rental's own booking page
 * (Airbnb, Booking.com or the developer's own site).
 */

const PLATFORM_LABEL = {
  airbnb: 'Airbnb',
  booking_com: 'Booking.com',
  direct: 'the booking site',
}

/** The platform as a visitor should read it, never the stored key. */
export const bookingPlatformLabel = (platform, url) => {
  if (PLATFORM_LABEL[platform]) return PLATFORM_LABEL[platform]
  const host = hostOf(url)
  if (host && /(^|\.)airbnb\./.test(host)) return 'Airbnb'
  if (host && /(^|\.)booking\.com$/.test(host)) return 'Booking.com'
  return 'the booking site'
}

const hostOf = (url) => {
  try {
    return new URL(url).hostname.toLowerCase()
  } catch {
    return null
  }
}

/**
 * The listing's booking URL if it is safe to send a visitor to: an absolute
 * http(s) address. Anything else (javascript:, relative paths, typos) is
 * treated as no link at all.
 */
export const safeBookingUrl = (url) => {
  if (typeof url !== 'string' || !url.trim()) return null
  try {
    const parsed = new URL(url.trim())
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null
  } catch {
    return null
  }
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/**
 * The URL to send the visitor to. On Airbnb, the dates and guest count they
 * already gave are carried over so the listing opens with them filled in.
 * Other platforms get the link exactly as the developer entered it.
 */
export const buildBookingUrl = (url, { checkIn, checkOut, guests } = {}) => {
  const safe = safeBookingUrl(url)
  if (!safe) return null

  const parsed = new URL(safe)
  if (!/(^|\.)airbnb\./.test(parsed.hostname.toLowerCase())) return safe

  const datesOk = ISO_DATE.test(checkIn || '') && ISO_DATE.test(checkOut || '') && checkOut > checkIn
  if (datesOk) {
    parsed.searchParams.set('check_in', checkIn)
    parsed.searchParams.set('check_out', checkOut)
  }
  const adults = Number(guests)
  if (Number.isInteger(adults) && adults > 0 && adults <= 50) {
    parsed.searchParams.set('adults', String(adults))
  }
  return parsed.toString()
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** True once the details we need before sending someone to book are in. */
export const hasRequiredLeadDetails = ({ name, email, phone, consent } = {}) =>
  Boolean(
    String(name || '').trim()
    && EMAIL.test(String(email || '').trim())
    && String(phone || '').replace(/\D/g, '').length >= 9
    && consent,
  )
