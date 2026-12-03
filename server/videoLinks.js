/**
 * GET /api/video/resolve?url=<TikTok share link>
 *
 * TikTok's share links (vt.tiktok.com/XXXX, vm.tiktok.com/XXXX,
 * tiktok.com/t/XXXX) do not contain the video id its player needs; they are
 * redirects to the full /@user/video/<id> link. A browser cannot follow a
 * cross-origin redirect and read where it went, so the server does it.
 *
 * Only TikTok share links are accepted, only redirects that stay on
 * tiktok.com are followed, and only the resulting full link is returned, so
 * this cannot be used to make the server fetch arbitrary addresses.
 */
import { RateLimiter, rateLimitMiddleware } from './rateLimit.js';

const SHORT_HOSTS = new Set(['vt.tiktok.com', 'vm.tiktok.com']);
const TIKTOK_HOST_RE = /(^|\.)tiktok\.com$/i;
const VIDEO_ID_RE = /\/(?:@([^/?#]+)\/video|v)\/(\d{8,25})/;
const MAX_HOPS = 4;
const TIMEOUT_MS = 5000;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX = 500;

/** The share link as a URL object, or null if it is not one. */
export function parseShortLink(raw) {
  if (typeof raw !== 'string' || raw.length > 300) return null;
  let url;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase();
  if (SHORT_HOSTS.has(host) && /^\/[A-Za-z0-9]+\/?$/.test(url.pathname)) return url;
  if ((host === 'tiktok.com' || host === 'www.tiktok.com') && /^\/t\/[A-Za-z0-9]+\/?$/.test(url.pathname)) {
    return url;
  }
  return null;
}

/** The canonical full link if `url` names a video, else null. */
export function canonicalVideoUrl(url) {
  if (!TIKTOK_HOST_RE.test(url.hostname)) return null;
  const match = url.pathname.match(VIDEO_ID_RE);
  if (!match) return null;
  const user = match[1] ? `@${match[1]}` : '@tiktok';
  return `https://www.tiktok.com/${user}/video/${match[2]}`;
}

/**
 * Follow a TikTok share link to the full video link. Resolves to the link, or
 * null when it does not lead to a TikTok video.
 */
export async function resolveTikTokShortLink(raw, { fetchImpl = fetch } = {}) {
  let current = parseShortLink(raw);
  if (!current) return null;

  for (let hop = 0; hop < MAX_HOPS; hop += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let response;
    try {
      response = await fetchImpl(current.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          // TikTok answers a bare client with a challenge page instead of
          // the redirect.
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
          Accept: 'text/html',
        },
      });
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
    // Only the status and Location header matter; do not read the body.
    response.body?.cancel?.().catch?.(() => {});

    const location = response.headers.get('location');
    if (response.status < 300 || response.status >= 400 || !location) return null;

    let next;
    try {
      next = new URL(location, current);
    } catch {
      return null;
    }
    if (next.protocol !== 'https:' || !TIKTOK_HOST_RE.test(next.hostname)) return null;

    const canonical = canonicalVideoUrl(next);
    if (canonical) return canonical;
    current = next;
  }
  return null;
}

const cache = new Map();

function cacheGet(key) {
  const hit = cache.get(key);
  if (!hit) return undefined;
  if (hit.expires < Date.now()) {
    cache.delete(key);
    return undefined;
  }
  return hit.value;
}

function cacheSet(key, value) {
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
  // Remember failures for a short while only, in case TikTok was down.
  cache.set(key, { value, expires: Date.now() + (value ? CACHE_TTL_MS : 5 * 60 * 1000) });
}

const resolveLimiter = new RateLimiter({ windowMs: 60_000, max: 30 });
setInterval(() => resolveLimiter.sweep(), 60_000).unref?.();

export function registerVideoLinkRoute(app, { resolve = resolveTikTokShortLink } = {}) {
  app.get(
    '/api/video/resolve',
    rateLimitMiddleware([{ limiter: resolveLimiter, scope: 'video-resolve', keyFor: (req) => req.ip }]),
    async (req, res) => {
      const raw = String(req.query.url || '');
      const parsed = parseShortLink(raw);
      if (!parsed) {
        return res.status(400).json({ error: 'Not a TikTok share link' });
      }

      const key = parsed.toString();
      let full = cacheGet(key);
      if (full === undefined) {
        full = await resolve(key);
        cacheSet(key, full);
      }

      if (!full) {
        return res.status(404).json({ error: 'Could not find the video behind that link' });
      }
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.json({ url: full });
    },
  );
}

/** For tests. */
export function clearVideoLinkCache() {
  cache.clear();
}
