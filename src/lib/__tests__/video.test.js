import { describe, expect, it, vi } from 'vitest'

import {
  describeVideo, detectVideoPlatform, getTikTokVideoId, isTikTokShortLink, isValidVideoUrl, resolveVideoUrl,
} from '../video'

const TIKTOK_FULL = 'https://www.tiktok.com/@katlego.stays/video/7441234567890123456?is_from_webapp=1'

describe('detectVideoPlatform', () => {
  it('recognises each platform, with or without https://', () => {
    expect(detectVideoPlatform('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('youtube')
    expect(detectVideoPlatform('https://youtu.be/dQw4w9WgXcQ')).toBe('youtube')
    expect(detectVideoPlatform('https://vt.tiktok.com/ZSsV7AWUU/')).toBe('tiktok')
    expect(detectVideoPlatform('tiktok.com/@katlego.stays/video/7441234567890123456')).toBe('tiktok')
    expect(detectVideoPlatform('https://www.instagram.com/reel/C9abcDEF123/')).toBe('instagram')
  })

  it('refuses links that only mention a platform', () => {
    expect(isValidVideoUrl('https://example.com/?next=tiktok.com')).toBe(false)
    expect(isValidVideoUrl('https://nottiktok.com/@a/video/7441234567890123456')).toBe(false)
    expect(isValidVideoUrl('')).toBe(false)
  })
})

describe('TikTok links', () => {
  it('knows a share link has no video id yet', () => {
    expect(isTikTokShortLink('https://vt.tiktok.com/ZSsV7AWUU/')).toBe(true)
    expect(isTikTokShortLink('https://vm.tiktok.com/ZMabc123/')).toBe(true)
    expect(isTikTokShortLink('https://www.tiktok.com/t/ZTabc123/')).toBe(true)
    expect(isTikTokShortLink(TIKTOK_FULL)).toBe(false)
    expect(isTikTokShortLink('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe(false)
  })

  it('reads the video id from every full link shape', () => {
    expect(getTikTokVideoId(TIKTOK_FULL)).toBe('7441234567890123456')
    expect(getTikTokVideoId('https://www.tiktok.com/embed/v2/7441234567890123456')).toBe('7441234567890123456')
    expect(getTikTokVideoId('https://m.tiktok.com/v/7441234567890123456.html')).toBe('7441234567890123456')
  })
})

describe('describeVideo', () => {
  it('plays YouTube in its landscape player, and Shorts upright', () => {
    expect(describeVideo('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toMatchObject({
      platform: 'youtube', orientation: 'landscape',
      embedUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ?rel=0&playsinline=1',
    })
    expect(describeVideo('https://www.youtube.com/shorts/dQw4w9WgXcQ').orientation).toBe('portrait')
  })

  it('plays a full TikTok link in TikTok\'s player', () => {
    const video = describeVideo(TIKTOK_FULL)
    expect(video.platform).toBe('tiktok')
    expect(video.orientation).toBe('portrait')
    expect(video.embedUrl).toMatch(/^https:\/\/www\.tiktok\.com\/player\/v1\/7441234567890123456\?/)
    expect(video.needsResolve).toBe(false)
  })

  it('has no player for a TikTok share link until it is resolved', () => {
    expect(describeVideo('https://vt.tiktok.com/ZSsV7AWUU/')).toMatchObject({
      platform: 'tiktok', embedUrl: null, needsResolve: true,
    })
  })

  it('plays Instagram posts and reels in Instagram\'s player', () => {
    expect(describeVideo('https://www.instagram.com/reels/C9abcDEF123/').embedUrl)
      .toBe('https://www.instagram.com/reel/C9abcDEF123/embed/')
    expect(describeVideo('https://www.instagram.com/p/C9abcDEF123/?igsh=x').embedUrl)
      .toBe('https://www.instagram.com/p/C9abcDEF123/embed/')
  })
})

describe('resolveVideoUrl', () => {
  it('asks the server for the full link behind a TikTok share link', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, json: async () => ({ url: TIKTOK_FULL }) }))
    await expect(resolveVideoUrl('https://vt.tiktok.com/ZSsV7AWUU/', { fetchImpl })).resolves.toBe(TIKTOK_FULL)
    expect(fetchImpl).toHaveBeenCalledWith(`/api/video/resolve?url=${encodeURIComponent('https://vt.tiktok.com/ZSsV7AWUU/')}`)
  })

  it('leaves links that need no resolving alone', async () => {
    const fetchImpl = vi.fn()
    await expect(resolveVideoUrl(TIKTOK_FULL, { fetchImpl })).resolves.toBe(TIKTOK_FULL)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('gives up quietly when the server cannot follow the link', async () => {
    const notFound = vi.fn(async () => ({ ok: false }))
    await expect(resolveVideoUrl('https://vt.tiktok.com/ZSsV7AWUU/', { fetchImpl: notFound })).resolves.toBeNull()
    const offline = vi.fn(async () => { throw new Error('offline') })
    await expect(resolveVideoUrl('https://vt.tiktok.com/ZSsV7AWUU/', { fetchImpl: offline })).resolves.toBeNull()
  })
})
