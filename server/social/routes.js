/**
 * HTTP surface for connected social accounts.
 *
 *   GET  /api/social/platforms                 which platforms can be connected
 *   POST /api/social/:platform/connect         start: returns the consent URL
 *   GET  /api/social/:platform/callback        the platform redirects here
 *   POST /api/social/accounts/:id/sync         refresh one account's numbers
 *   POST /api/social/accounts/:id/disconnect   unlink and forget the tokens
 *
 * Reads of the linked accounts and their numbers go straight to Supabase
 * from the browser, under RLS; only actions that need a token live here.
 */

import { RateLimiter, rateLimitMiddleware } from '../rateLimit.js';
import { isUuid } from '../leads.js';
import { PLATFORM_IDS } from './providers.js';
import { SocialError, STATE_TTL_MS } from './service.js';

export const NONCE_COOKIE = 'ah_social_nonce';

export function readCookie(req, name) {
  const header = req.headers?.cookie || '';
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

function nonceCookie(value, { secure, maxAgeSeconds }) {
  return [
    `${NONCE_COOKIE}=${encodeURIComponent(value)}`,
    'Path=/api/social',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
    secure ? 'Secure' : null,
  ].filter(Boolean).join('; ');
}

export function registerSocialRoutes(app, {
  authenticate,
  service,
  appBaseUrl,
  secureCookies,
  log = () => {},
}) {
  const actionLimiter = new RateLimiter({ windowMs: 10 * 60 * 1000, max: 20 });
  setInterval(() => actionLimiter.sweep(), 10 * 60 * 1000).unref?.();
  const limits = rateLimitMiddleware([
    { limiter: actionLimiter, scope: 'social', keyFor: (req) => req.caller?.id },
  ]);

  const settingsUrl = (params) => `${appBaseUrl}/creator/settings?${new URLSearchParams(params)}#connected-accounts`;

  const fail = (res, req, error) => {
    const status = error instanceof SocialError ? error.status : 500;
    if (!(error instanceof SocialError)) {
      log('error', 'social_request_failed', { requestId: req.requestId, error: error.message });
    }
    return res.status(status).json({
      success: false,
      error: error instanceof SocialError ? error.message : 'Something went wrong.',
      code: error.code || null,
      requestId: req.requestId,
    });
  };

  const validPlatform = (req, res, next) => {
    if (!PLATFORM_IDS.includes(req.params.platform)) {
      return res.status(404).json({ success: false, error: 'Unknown platform.', requestId: req.requestId });
    }
    return next();
  };

  app.get('/api/social/platforms', authenticate, (req, res) => {
    res.json({ success: true, platforms: service.availablePlatforms() });
  });

  app.post('/api/social/:platform/connect', authenticate, limits, validPlatform, async (req, res) => {
    try {
      const { url, nonce } = await service.startConnect(req.caller.id, req.params.platform);
      res.setHeader('Set-Cookie', nonceCookie(nonce, {
        secure: secureCookies,
        maxAgeSeconds: Math.floor(STATE_TTL_MS / 1000),
      }));
      return res.json({ success: true, url });
    } catch (error) {
      return fail(res, req, error);
    }
  });

  // A top-level browser navigation from the platform, not a fetch: answer
  // with a redirect back into the app either way.
  app.get('/api/social/:platform/callback', validPlatform, async (req, res) => {
    const { platform } = req.params;
    const cookieNonce = readCookie(req, NONCE_COOKIE);
    res.setHeader('Set-Cookie', nonceCookie('', { secure: secureCookies, maxAgeSeconds: 0 }));
    res.setHeader('Cache-Control', 'no-store');

    if (req.query.error) {
      return res.redirect(303, settingsUrl({ social: platform, result: 'error', reason: 'denied' }));
    }

    try {
      await service.completeConnect({
        platform,
        code: typeof req.query.code === 'string' ? req.query.code : null,
        state: typeof req.query.state === 'string' ? req.query.state : null,
        cookieNonce,
      });
      log('info', 'social_connected', { requestId: req.requestId, platform });
      return res.redirect(303, settingsUrl({ social: platform, result: 'connected' }));
    } catch (error) {
      const reason = error instanceof SocialError ? error.code : 'failed';
      log(error instanceof SocialError ? 'warn' : 'error', 'social_connect_failed', {
        requestId: req.requestId,
        platform,
        reason,
        error: error instanceof SocialError ? undefined : error.message,
      });
      return res.redirect(303, settingsUrl({ social: platform, result: 'error', reason }));
    }
  });

  app.post('/api/social/accounts/:id/sync', authenticate, limits, async (req, res) => {
    if (!isUuid(req.params.id)) return res.status(400).json({ success: false, error: 'Invalid account id.' });
    try {
      const account = await service.syncOwnAccount(req.caller.id, req.params.id);
      return res.json({ success: true, account });
    } catch (error) {
      return fail(res, req, error);
    }
  });

  app.post('/api/social/accounts/:id/disconnect', authenticate, limits, async (req, res) => {
    if (!isUuid(req.params.id)) return res.status(400).json({ success: false, error: 'Invalid account id.' });
    try {
      await service.disconnect(req.caller.id, req.params.id);
      return res.json({ success: true });
    } catch (error) {
      return fail(res, req, error);
    }
  });
}
