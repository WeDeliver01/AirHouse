import { expect, test } from '@playwright/test'
import { installSupabaseMock, seedData, visit } from './support/supabaseMock.js'

/**
 * Journeys: a short-term rental's campaign link sends visitors on to book,
 * and a property listing saves its photos even when Save has to be retried.
 */

const AIRBNB = 'https://www.airbnb.co.uk/rooms/1525230083215466527?unique_share_id=abc'

const withStayCampaign = () => {
  const data = seedData()
  data.campaigns.push({
    id: 'camp-stay', developer_id: 'dev-1', title: 'Waterkloof Stay',
    property_name: 'Airy Waterkloof Suite', property_location: 'Waterkloof, Pretoria',
    property_type: 'getaway_stay', status: 'open', referral_code: 'STAY1',
    property_images: [], brochure_urls: [], description: 'A private suite.',
    created_at: '2026-11-20T09:00:00Z',
    property: {
      listing_category: 'short_term_rental', booking_platform: 'airbnb',
      external_booking_url: AIRBNB, nightly_rate: 999, guest_capacity: 2,
    },
    developer: { full_name: 'Dev One', company_name: 'Atlas Property', avatar_url: null },
  })
  return data
}

test.describe('Book Stay on a short-term rental campaign link', () => {
  test('the button waits for the details, saves the lead, then opens the Airbnb listing', async ({ page }) => {
    const state = await installSupabaseMock(page, { data: withStayCampaign() })
    await page.route('https://www.airbnb.co.uk/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Airbnb listing</h1>' }))

    await visit(page, '/lead/camp-stay')
    await expect(page.getByRole('heading', { name: 'Book This Stay' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Submit Enquiry' })).toHaveCount(0)

    const book = page.getByRole('button', { name: 'Book Stay' })
    await expect(book).toBeDisabled()

    await page.getByLabel('Full Name').fill('Lerato Mokoena')
    await page.getByLabel('Email Address').fill('lerato@example.com')
    await page.getByLabel('Phone Number').fill('0821234567')
    await page.getByLabel('Check-in (Optional)').fill('2026-12-20')
    await page.getByLabel('Check-out (Optional)').fill('2026-12-23')
    await page.getByLabel('Number of Guests (Optional)').fill('2')
    await expect(book).toBeDisabled()

    await page.getByRole('checkbox').first().check()
    await expect(book).toBeEnabled()

    await page.waitForTimeout(2100)
    await book.click()

    await expect(page).toHaveURL(/airbnb\.co\.uk\/rooms\/1525230083215466527/, { timeout: 10_000 })
    const landed = new URL(page.url())
    expect(landed.searchParams.get('unique_share_id')).toBe('abc')
    expect(landed.searchParams.get('check_in')).toBe('2026-12-20')
    expect(landed.searchParams.get('check_out')).toBe('2026-12-23')
    expect(landed.searchParams.get('adults')).toBe('2')

    const leads = state.inserts.filter((i) => i.table === 'leads')
    expect(leads).toHaveLength(1)
    const lead = leads[0].rows[0]
    expect(lead).toMatchObject({
      campaign_id: 'camp-stay', lead_email: 'lerato@example.com', consent_given: true,
      check_in_date: '2026-12-20', check_out_date: '2026-12-23', guest_count: 2,
    })
    expect(JSON.parse(lead.notes).sent_to_booking).toBe('Airbnb')
  })

  test('a stay with no booking link keeps the enquiry form', async ({ page }) => {
    const data = withStayCampaign()
    data.campaigns.find((c) => c.id === 'camp-stay').property.external_booking_url = null
    await installSupabaseMock(page, { data })

    await visit(page, '/lead/camp-stay')
    await expect(page.getByRole('heading', { name: 'Enquire About This Stay' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Submit Enquiry' })).toBeVisible()
  })
})

test.describe('Saving a property listing', () => {
  test('Save with a missing field says which field, instead of doing nothing', async ({ page }) => {
    const state = await installSupabaseMock(page, { signedInAs: 'dev@example.com' })
    await visit(page, '/developer/properties/new')

    await page.getByLabel('Title *').fill('Garden Suite')
    await page.getByLabel('Category *').selectOption('short_term_rental')
    await page.getByRole('button', { name: 'Create Property' }).click()

    await expect(page.getByText('Please fix: Listing URL')).toBeVisible()
    await expect(page.getByText('Required for short-term rentals')).toBeInViewport()
    expect(state.inserts.filter((i) => i.table === 'properties')).toHaveLength(0)
  })

  test('a failed photo upload can be retried without creating the listing twice', async ({ page }) => {
    const state = await installSupabaseMock(page, { signedInAs: 'dev@example.com' })

    // The first upload is refused, as Storage does for an oversized file.
    let uploadAttempts = 0
    await page.route('**/storage/v1/object/property-photos/**', (route) => {
      uploadAttempts += 1
      if (uploadAttempts === 1) {
        return route.fulfill({
          status: 413, contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*' },
          body: JSON.stringify({ statusCode: '413', error: 'Payload too large', message: 'The object exceeded the maximum allowed size' }),
        })
      }
      return route.fallback()
    })

    await visit(page, '/developer/properties/new')
    await page.getByLabel('Title *').fill('Garden Suite')
    await page.locator('input[type="file"][accept="image/*"]').setInputFiles({
      name: 'cover.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
    })
    await expect(page.getByText('PENDING')).toBeVisible()

    const save = page.getByRole('button', { name: 'Create Property' })
    await save.click()
    await expect(page.getByText(/did not upload: cover\.jpg/)).toBeVisible()
    await expect(page.getByText('PENDING')).toBeVisible()
    await expect(page).toHaveURL(/\/developer\/properties\/new$/)

    await save.click()
    await expect(page).toHaveURL(/\/developer\/properties$/)

    expect(state.inserts.filter((i) => i.table === 'properties')).toHaveLength(1)
    const saved = state.db.properties.find((p) => p.title === 'Garden Suite')
    expect(saved.photo_urls).toHaveLength(1)
    expect(saved.photo_urls[0]).toMatch(/\/storage\/v1\/object\/public\/property-photos\/dev-1\//)
  })
})
