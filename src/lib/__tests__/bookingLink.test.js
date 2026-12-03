import { describe, expect, it } from 'vitest'

import {
  bookingPlatformLabel, buildBookingUrl, hasRequiredLeadDetails, safeBookingUrl,
} from '../bookingLink'

const AIRBNB = 'https://www.airbnb.co.uk/rooms/1525230083215466527?unique_share_id=abc&s=76'

describe('safeBookingUrl', () => {
  it('accepts an absolute https link', () => {
    expect(safeBookingUrl(AIRBNB)).toBe(AIRBNB)
  })

  it('refuses anything a visitor should not be sent to', () => {
    expect(safeBookingUrl('javascript:alert(1)')).toBeNull()
    expect(safeBookingUrl('/rooms/1')).toBeNull()
    expect(safeBookingUrl('airbnb.com/rooms/1')).toBeNull()
    expect(safeBookingUrl('')).toBeNull()
    expect(safeBookingUrl(null)).toBeNull()
  })
})

describe('buildBookingUrl', () => {
  it('carries dates and guests over to Airbnb, keeping the link as entered', () => {
    const url = new URL(buildBookingUrl(AIRBNB, { checkIn: '2026-12-20', checkOut: '2026-12-23', guests: '2' }))
    expect(url.pathname).toBe('/rooms/1525230083215466527')
    expect(url.searchParams.get('unique_share_id')).toBe('abc')
    expect(url.searchParams.get('check_in')).toBe('2026-12-20')
    expect(url.searchParams.get('check_out')).toBe('2026-12-23')
    expect(url.searchParams.get('adults')).toBe('2')
  })

  it('leaves out dates that are missing or back to front', () => {
    const url = new URL(buildBookingUrl(AIRBNB, { checkIn: '2026-12-23', checkOut: '2026-12-20' }))
    expect(url.searchParams.has('check_in')).toBe(false)
    expect(url.searchParams.has('check_out')).toBe(false)
    expect(buildBookingUrl(AIRBNB, {})).toBe(AIRBNB)
  })

  it('sends other platforms to the link exactly as entered', () => {
    const link = 'https://www.booking.com/hotel/za/example.html'
    expect(buildBookingUrl(link, { checkIn: '2026-12-20', checkOut: '2026-12-23', guests: 2 })).toBe(link)
  })

  it('has nowhere to send an unsafe link', () => {
    expect(buildBookingUrl('javascript:alert(1)')).toBeNull()
  })
})

describe('bookingPlatformLabel', () => {
  it('shows the platform name, never the stored key', () => {
    expect(bookingPlatformLabel('airbnb')).toBe('Airbnb')
    expect(bookingPlatformLabel('booking_com')).toBe('Booking.com')
  })

  it('works the platform out from the link when none was chosen', () => {
    expect(bookingPlatformLabel('', AIRBNB)).toBe('Airbnb')
    expect(bookingPlatformLabel(null, 'https://example.com/book')).toBe('the booking site')
  })
})

describe('hasRequiredLeadDetails', () => {
  const complete = { name: 'Lerato', email: 'lerato@example.com', phone: '082 123 4567', consent: true }

  it('is ready once name, email, phone and consent are in', () => {
    expect(hasRequiredLeadDetails(complete)).toBe(true)
    expect(hasRequiredLeadDetails({ ...complete, phone: '+27 82 123 4567' })).toBe(true)
  })

  it('is not ready while anything is missing or malformed', () => {
    expect(hasRequiredLeadDetails({ ...complete, name: '  ' })).toBe(false)
    expect(hasRequiredLeadDetails({ ...complete, email: 'lerato@' })).toBe(false)
    expect(hasRequiredLeadDetails({ ...complete, phone: '0821' })).toBe(false)
    expect(hasRequiredLeadDetails({ ...complete, consent: false })).toBe(false)
    expect(hasRequiredLeadDetails()).toBe(false)
  })
})
