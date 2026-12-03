// URL detection/parsing for the video embeds a developer can attach to a
// property listing (property.video_urls), alongside its photos.
//
// Every platform is played through its own iframe player rather than its
// embed.js script: the site's Content-Security-Policy only has to allow those
// players in frame-src, and no third-party script runs on our pages.

const YOUTUBE_RE = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i
const YOUTUBE_SHORTS_RE = /youtube\.com\/shorts\//i
const TIKTOK_RE = /(^|\.)tiktok\.com$/i
// A full TikTok link names the video: /@user/video/<id>, /embed/v2/<id>,
// /player/v1/<id>, or the mobile /v/<id>.html.
const TIKTOK_VIDEO_ID_RE = /tiktok\.com\/(?:@[^/?#]+\/video|embed(?:\/v2)?|player\/v1|v)\/(\d{8,25})/i
const INSTAGRAM_RE = /instagram\.com\/(p|reels?|tv)\/([A-Za-z0-9_-]+)/i

export const VIDEO_PLATFORM_LABELS = {
  youtube: 'YouTube',
  tiktok: 'TikTok',
  instagram: 'Instagram',
}

// Links are often pasted without the scheme (tiktok.com/@user/video/...).
const parseUrl = (url) => {
  const raw = String(url || '').trim()
  if (!raw) return null
  try {
    return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`)
  } catch {
    return null
  }
}

const hostOf = (url) => parseUrl(url)?.hostname.toLowerCase() || null

export function detectVideoPlatform(url) {
  if (!url) return null
  if (YOUTUBE_RE.test(url)) return 'youtube'
  if (INSTAGRAM_RE.test(url)) return 'instagram'
  const host = hostOf(url)
  if (host && TIKTOK_RE.test(host)) return 'tiktok'
  return null
}

export function isValidVideoUrl(url) {
  return detectVideoPlatform(url) !== null
}

/**
 * A TikTok share link (vt.tiktok.com/..., vm.tiktok.com/..., tiktok.com/t/...)
 * does not contain the video id, so it has to be followed to the full link
 * before the player can show it. Browsers cannot follow it themselves (CORS),
 * so the server does: see /api/video/resolve.
 */
export function isTikTokShortLink(url) {
  const host = hostOf(url)
  if (!host || !TIKTOK_RE.test(host)) return false
  if (TIKTOK_VIDEO_ID_RE.test(url)) return false
  if (host === 'vt.tiktok.com' || host === 'vm.tiktok.com') return true
  return /^\/t\/[A-Za-z0-9]+\/?$/.test(parseUrl(url)?.pathname || '')
}

export function getTikTokVideoId(url) {
  const match = String(url || '').match(TIKTOK_VIDEO_ID_RE)
  return match ? match[1] : null
}

export function getYouTubeEmbedUrl(url) {
  const match = String(url || '').match(YOUTUBE_RE)
  return match ? `https://www.youtube.com/embed/${match[1]}?rel=0&playsinline=1` : null
}

export function getTikTokEmbedUrl(url) {
  const id = getTikTokVideoId(url)
  return id ? `https://www.tiktok.com/player/v1/${id}?description=1&music_info=1&rel=0` : null
}

export function getInstagramEmbedUrl(url) {
  const match = String(url || '').match(INSTAGRAM_RE)
  if (!match) return null
  const kind = match[1].toLowerCase() === 'reels' ? 'reel' : match[1].toLowerCase()
  return `https://www.instagram.com/${kind}/${match[2]}/embed/`
}

/**
 * How to show a video: the player URL and its shape. `embedUrl` is null when
 * the link cannot be played as it stands (a TikTok short link still to be
 * resolved, or an unrecognised link).
 */
export function describeVideo(url) {
  const platform = detectVideoPlatform(url)
  if (platform === 'youtube') {
    return {
      platform,
      embedUrl: getYouTubeEmbedUrl(url),
      orientation: YOUTUBE_SHORTS_RE.test(url) ? 'portrait' : 'landscape',
    }
  }
  if (platform === 'tiktok') {
    return { platform, embedUrl: getTikTokEmbedUrl(url), orientation: 'portrait', needsResolve: isTikTokShortLink(url) }
  }
  if (platform === 'instagram') {
    return { platform, embedUrl: getInstagramEmbedUrl(url), orientation: 'portrait' }
  }
  return { platform: null, embedUrl: null, orientation: 'landscape' }
}

/**
 * Ask our server for the full link behind a TikTok short link. Resolves to
 * the full link, or null if it cannot be followed.
 */
// One lookup per share link per page load, however many players show it.
const resolving = new Map()

export function resolveVideoUrl(url, { fetchImpl } = {}) {
  if (!isTikTokShortLink(url)) return Promise.resolve(url)
  if (fetchImpl) return lookUp(url, fetchImpl)
  if (!resolving.has(url)) {
    const pending = lookUp(url, fetch)
    resolving.set(url, pending)
    // Forget failures so a later render can try again.
    pending.then((full) => { if (!full) resolving.delete(url) })
  }
  return resolving.get(url)
}

async function lookUp(url, fetchImpl) {
  try {
    const res = await fetchImpl(`/api/video/resolve?url=${encodeURIComponent(url)}`)
    if (!res.ok) return null
    const body = await res.json()
    return typeof body?.url === 'string' && getTikTokVideoId(body.url) ? body.url : null
  } catch {
    return null
  }
}
