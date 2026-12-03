import { expect, test } from '@playwright/test'
import { installSupabaseMock, seedData, visit } from './support/supabaseMock.js'

/**
 * Journeys: a listing's videos play on the pages leads and visitors see,
 * including a TikTok share link that has to be resolved first.
 */

const SHORT = 'https://vt.tiktok.com/ZSsV7AWUU/'
const FULL = 'https://www.tiktok.com/@katlego.stays/video/7441234567890123456'

const withVideos = (video_urls) => {
  const data = seedData()
  data.campaigns.push({
    id: 'camp-stay', developer_id: 'dev-1', title: 'Waterkloof Stay',
    property_name: 'Airy Waterkloof Suite', property_location: 'Waterkloof, Pretoria',
    property_type: 'getaway_stay', status: 'open', referral_code: 'STAY1',
    property_images: [], brochure_urls: [], description: 'A private suite.',
    created_at: '2026-11-20T09:00:00Z',
    property: {
      listing_category: 'short_term_rental', booking_platform: 'airbnb',
      external_booking_url: 'https://www.airbnb.co.uk/rooms/1', video_urls,
    },
    developer: { full_name: 'Dev One', company_name: 'Atlas Property', avatar_url: null },
  })
  return data
}

// Keep the real players out of the test run.
const stubPlayers = async (page) => {
  for (const host of ['https://www.tiktok.com/**', 'https://www.youtube.com/**', 'https://www.instagram.com/**']) {
    await page.route(host, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<p>player</p>' }))
  }
}

test.describe('Listing videos', () => {
  test('a TikTok share link on the lead page is resolved and plays in TikTok\'s player', async ({ page }) => {
    await installSupabaseMock(page, { data: withVideos([SHORT]) })
    await stubPlayers(page)
    const asked = []
    await page.route('**/api/video/resolve?**', (route) => {
      asked.push(new URL(route.request().url()).searchParams.get('url'))
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ url: FULL }) })
    })

    await visit(page, '/lead/camp-stay')

    const player = page.getByTitle('TikTok video player')
    await expect(player).toBeVisible()
    await expect(player).toHaveAttribute('src', /^https:\/\/www\.tiktok\.com\/player\/v1\/7441234567890123456\?/)
    expect(asked).toEqual([SHORT])
  })

  test('YouTube and Instagram links play straight away', async ({ page }) => {
    await installSupabaseMock(page, {
      data: withVideos(['https://youtu.be/dQw4w9WgXcQ', 'https://www.instagram.com/reel/C9abcDEF123/']),
    })
    await stubPlayers(page)
    await visit(page, '/lead/camp-stay')

    await expect(page.getByRole('heading', { name: 'Videos' })).toBeVisible()
    await expect(page.getByTitle('YouTube video player'))
      .toHaveAttribute('src', 'https://www.youtube.com/embed/dQw4w9WgXcQ?rel=0&playsinline=1')
    await expect(page.getByTitle('Instagram video player'))
      .toHaveAttribute('src', 'https://www.instagram.com/reel/C9abcDEF123/embed/')
  })

  test('when a share link cannot be resolved, visitors still get a link to the video', async ({ page }) => {
    await installSupabaseMock(page, { data: withVideos([SHORT]) })
    await page.route('**/api/video/resolve?**', (route) =>
      route.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"nope"}' }))

    await visit(page, '/lead/camp-stay')
    const link = page.getByRole('link', { name: /Watch on TikTok/ })
    await expect(link).toBeVisible()
    await expect(link).toHaveAttribute('href', SHORT)
  })

  test('a listing with no videos shows no video section', async ({ page }) => {
    await installSupabaseMock(page, { data: withVideos([]) })
    await visit(page, '/lead/camp-stay')
    await expect(page.getByRole('heading', { name: 'Book This Stay' })).toBeVisible()
    await expect(page.getByRole('heading', { name: /^Videos?$/ })).toHaveCount(0)
  })

  test('the editor saves a TikTok share link as the full video link', async ({ page }) => {
    const state = await installSupabaseMock(page, { signedInAs: 'dev@example.com' })
    await stubPlayers(page)
    await page.route('**/api/video/resolve?**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ url: FULL }) }))

    await visit(page, '/developer/properties/new')
    await page.getByLabel('Title *').fill('Garden Suite')
    await page.getByPlaceholder('https://www.youtube.com/watch?v=...').fill(SHORT)
    await page.getByRole('button', { name: 'Add', exact: true }).click()
    await expect(page.getByTitle('TikTok video player')).toBeVisible()

    await page.getByRole('button', { name: 'Create Property' }).click()
    await expect(page).toHaveURL(/\/developer\/properties$/)
    const saved = state.db.properties.find((p) => p.title === 'Garden Suite')
    expect(saved.video_urls).toEqual([FULL])
  })
})
