import crypto from 'crypto';
import express from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildProviders, summarise } from '../social/providers.js';
import { createSocialService, SocialError } from '../social/service.js';
import { NONCE_COOKIE, readCookie, registerSocialRoutes } from '../social/routes.js';
import { parseKey, pkcePair, seal, sealJson, unseal, unsealJson } from '../social/tokenCrypto.js';

const KEY = crypto.randomBytes(32);
const CREATOR = '22222222-2222-4222-8222-222222222222';
const OTHER_CREATOR = '33333333-3333-4333-8333-333333333333';
const DEVELOPER = '11111111-1111-4111-8111-111111111111';

const socialConfig = {
  instagram: { clientId: 'ig-app', clientSecret: 'ig-secret', graphVersion: 'v23.0' },
  tiktok: { clientId: 'tt-key', clientSecret: 'tt-secret' },
  youtube: { clientId: 'g-client', clientSecret: 'g-secret' },
};

function memoryStore() {
  const roles = { [CREATOR]: 'creator', [OTHER_CREATOR]: 'creator', [DEVELOPER]: 'developer' };
  const accounts = new Map();
  const tokens = new Map();
  const metrics = [];
  return {
    accounts, tokens, metrics,
    async getProfileRole(id) { return roles[id] || null; },
    async findAccountByProvider(platform, pid) {
      return [...accounts.values()].find((a) => a.platform === platform && a.provider_account_id === pid) || null;
    },
    async upsertAccount(row) {
      const existing = [...accounts.values()].find((a) => a.creator_id === row.creator_id && a.platform === row.platform);
      const saved = { ...(existing || { id: crypto.randomUUID() }), ...row };
      accounts.set(saved.id, saved);
      return saved;
    },
    async getAccount(id) { return accounts.get(id) || null; },
    async updateAccount(id, patch) {
      const saved = { ...accounts.get(id), ...patch };
      accounts.set(id, saved);
      return saved;
    },
    async deleteAccount(id) { accounts.delete(id); tokens.delete(id); },
    async getTokens(id) { return tokens.get(id) || null; },
    async saveTokens(row) { tokens.set(row.account_id, row); },
    async insertMetrics(row) { metrics.push(row); },
    async listStaleAccounts() { return [...accounts.values()].filter((a) => a.status === 'active'); },
  };
}

/** A tiny fake of the three platforms' APIs. */
function fakeFetch({ tiktokOpenId = 'tt-open-1', failRefresh = false } = {}) {
  const calls = [];
  const json = (status, body) => ({ ok: status < 400, status, text: async () => JSON.stringify(body) });
  const impl = async (url, init = {}) => {
    calls.push({ url, init });
    const u = new URL(url);
    const form = init.body && init.headers?.['Content-Type']?.includes('urlencoded')
      ? Object.fromEntries(new URLSearchParams(init.body)) : null;

    if (u.host === 'open.tiktokapis.com' && u.pathname === '/v2/oauth/token/') {
      if (form.grant_type === 'refresh_token' && failRefresh) {
        return json(400, { error: 'invalid_grant', error_description: 'Refresh token is invalid' });
      }
      if (form.code === 'bad-code') return json(400, { error: 'invalid_request', error_description: 'Code expired' });
      return json(200, {
        access_token: `tt-access-${form.grant_type}`, refresh_token: 'tt-refresh', expires_in: 86400,
        refresh_expires_in: 31536000, open_id: tiktokOpenId, scope: 'user.info.basic,video.list',
      });
    }
    if (u.host === 'open.tiktokapis.com' && u.pathname === '/v2/user/info/') {
      return json(200, { data: { user: {
        open_id: tiktokOpenId, username: 'sandtonstays', display_name: 'Sandton Stays',
        avatar_url: 'https://p16.tiktokcdn.com/a.jpg', follower_count: 20000, following_count: 10, video_count: 3,
      } }, error: { code: 'ok' } });
    }
    if (u.host === 'open.tiktokapis.com' && u.pathname === '/v2/video/list/') {
      return json(200, { data: { videos: [
        { view_count: 1000, like_count: 100, comment_count: 10 },
        { view_count: 3000, like_count: 300, comment_count: 30 },
      ] }, error: { code: 'ok' } });
    }
    if (u.host === 'open.tiktokapis.com' && u.pathname === '/v2/oauth/revoke/') return json(200, {});

    if (u.host === 'oauth2.googleapis.com' && u.pathname === '/token') {
      return json(200, { access_token: 'g-access', refresh_token: 'g-refresh', expires_in: 3600, scope: 'a b' });
    }
    if (u.host === 'www.googleapis.com' && u.pathname === '/youtube/v3/channels') {
      return json(200, { items: [{
        id: 'UC123', snippet: { title: 'Cape Homes', customUrl: '@capehomes', thumbnails: { default: { url: 'https://yt/a.jpg' } } },
        statistics: { subscriberCount: '5000', videoCount: '40', viewCount: '900000' },
        contentDetails: { relatedPlaylists: { uploads: 'UU123' } },
      }] });
    }
    if (u.pathname === '/youtube/v3/playlistItems') {
      return json(200, { items: [{ contentDetails: { videoId: 'v1' } }, { contentDetails: { videoId: 'v2' } }] });
    }
    if (u.pathname === '/youtube/v3/videos') {
      return json(200, { items: [
        { statistics: { viewCount: '2000', likeCount: '50', commentCount: '5' } },
        { statistics: { viewCount: '4000', likeCount: '150', commentCount: '15' } },
      ] });
    }
    if (u.host === 'youtubeanalytics.googleapis.com') return json(200, { rows: [[12345]] });

    if (u.host === 'api.instagram.com') return json(200, { access_token: 'ig-short', user_id: 1784 });
    if (u.host === 'graph.instagram.com' && u.pathname === '/access_token') {
      return json(200, { access_token: 'ig-long', expires_in: 5184000 });
    }
    if (u.host === 'graph.instagram.com' && u.pathname.endsWith('/me')) {
      return json(200, { user_id: '1784', username: 'durbanlofts', name: 'Durban Lofts', followers_count: 1000, follows_count: 5, media_count: 9 });
    }
    if (u.host === 'graph.instagram.com' && u.pathname.endsWith('/me/media')) {
      return json(200, { data: [{ like_count: 40, comments_count: 10 }, { like_count: 60, comments_count: 10 }] });
    }
    if (u.host === 'graph.instagram.com' && u.pathname.endsWith('/me/insights')) {
      return json(400, { error: { message: 'Not enough data', type: 'OAuthException', code: 100 } });
    }
    return json(404, { error: 'not mocked' });
  };
  impl.calls = calls;
  return impl;
}

function setup(opts = {}) {
  const store = memoryStore();
  const fetchImpl = fakeFetch(opts);
  let clock = Date.parse('2026-12-18T10:00:00Z');
  const service = createSocialService({
    providers: buildProviders(socialConfig, fetchImpl, () => clock),
    store,
    key: opts.noKey ? null : KEY,
    redirectBaseUrl: 'https://airhouse.test',
    now: () => clock,
  });
  return { store, service, fetchImpl, tick: (ms) => { clock += ms; } };
}

async function connect(service, platform, creator = CREATOR, code = 'good-code') {
  const { url, nonce } = await service.startConnect(creator, platform);
  const state = new URL(url).searchParams.get('state');
  return service.completeConnect({ platform, code, state, cookieNonce: nonce });
}

describe('token sealing', () => {
  it('round-trips and rejects tampering or the wrong key', () => {
    const sealed = seal('secret-token', KEY);
    expect(sealed.startsWith('v1.')).toBe(true);
    expect(sealed).not.toContain('secret-token');
    expect(unseal(sealed, KEY)).toBe('secret-token');
    expect(unseal(sealed, crypto.randomBytes(32))).toBeNull();
    const parts = sealed.split('.');
    parts[3] = Buffer.from('tampered').toString('base64url');
    expect(unseal(parts.join('.'), KEY)).toBeNull();
    expect(unsealJson(sealJson({ a: 1 }, KEY), KEY)).toEqual({ a: 1 });
  });

  it('parses 32-byte keys in hex or base64 and refuses anything else', () => {
    expect(parseKey(KEY.toString('hex'))?.equals(KEY)).toBe(true);
    expect(parseKey(KEY.toString('base64'))?.equals(KEY)).toBe(true);
    expect(parseKey('too-short')).toBeNull();
    expect(parseKey('')).toBeNull();
  });

  it('builds an S256 PKCE pair', () => {
    const { verifier, challenge } = pkcePair();
    expect(crypto.createHash('sha256').update(verifier).digest('base64url')).toBe(challenge);
  });
});

describe('summarise', () => {
  it('averages recent posts and computes engagement against followers', () => {
    const s = summarise({ followers: 1000, recent: [{ likes: 40, comments: 10 }, { likes: 60, comments: 10 }] });
    expect(s.avg_likes).toBe(50);
    expect(s.avg_comments).toBe(10);
    expect(s.engagement_rate).toBe(0.06);
  });

  it('leaves engagement empty without followers', () => {
    expect(summarise({ followers: null, recent: [{ likes: 1 }] }).engagement_rate).toBeNull();
  });
});

describe('providers', () => {
  it('only builds platforms with both a client id and a secret', () => {
    const p = buildProviders({ instagram: { clientId: 'x', clientSecret: '' }, tiktok: socialConfig.tiktok }, fakeFetch());
    expect(Object.keys(p)).toEqual(['tiktok']);
  });

  it('asks for read-only scopes everywhere', () => {
    const p = buildProviders(socialConfig, fakeFetch());
    const all = Object.values(p).flatMap((x) => x.scopes).join(' ');
    expect(all).not.toMatch(/publish|upload|manage_comments|content_publish|video\.publish|youtube(?!\.readonly)\b/);
  });
});

describe('connecting an account', () => {
  it('connects TikTok, stores verified numbers and seals the tokens', async () => {
    const { service, store } = setup();
    const account = await connect(service, 'tiktok');

    expect(account.username).toBe('sandtonstays');
    expect(account.followers_count).toBe(20000);
    expect(account.avg_views).toBe(2000);
    expect(account.status).toBe('active');

    const tokenRow = store.tokens.get(account.id);
    expect(tokenRow.access_token_enc).not.toContain('tt-access');
    expect(unseal(tokenRow.access_token_enc, KEY)).toBe('tt-access-authorization_code');
    expect(store.metrics).toHaveLength(1);
  });

  it('uses PKCE for YouTube and keeps the verifier out of the consent URL', async () => {
    const { service, fetchImpl } = setup();
    const { url, nonce } = await service.startConnect(CREATOR, 'youtube');
    const q = new URL(url).searchParams;
    expect(q.get('code_challenge_method')).toBe('S256');
    expect(q.get('access_type')).toBe('offline');

    const state = q.get('state');
    const verifier = unsealJson(state, KEY).v;
    expect(url).not.toContain(verifier);

    const account = await service.completeConnect({ platform: 'youtube', code: 'c', state, cookieNonce: nonce });
    expect(account.followers_count).toBe(5000);
    expect(account.views_28d).toBe(12345);
    expect(account.profile_url).toBe('https://www.youtube.com/@capehomes');

    const tokenCall = fetchImpl.calls.find((c) => c.url === 'https://oauth2.googleapis.com/token');
    expect(new URLSearchParams(tokenCall.init.body).get('code_verifier')).toBe(verifier);
  });

  it('connects Instagram even when account insights are unavailable', async () => {
    const { service } = setup();
    const account = await connect(service, 'instagram');
    expect(account.username).toBe('durbanlofts');
    expect(account.engagement_rate).toBe(0.06);
    expect(account.views_28d).toBeNull();
  });

  it('refuses a callback whose cookie nonce does not match (connect-CSRF)', async () => {
    const { service } = setup();
    const { url } = await service.startConnect(CREATOR, 'tiktok');
    const state = new URL(url).searchParams.get('state');
    await expect(service.completeConnect({ platform: 'tiktok', code: 'c', state, cookieNonce: 'someone-else' }))
      .rejects.toMatchObject({ code: 'nonce_mismatch' });
  });

  it('refuses expired, forged or cross-platform state', async () => {
    const { service, tick } = setup();
    const { url, nonce } = await service.startConnect(CREATOR, 'tiktok');
    const state = new URL(url).searchParams.get('state');

    await expect(service.completeConnect({ platform: 'youtube', code: 'c', state, cookieNonce: nonce }))
      .rejects.toMatchObject({ code: 'bad_state' });
    await expect(service.completeConnect({ platform: 'tiktok', code: 'c', state: 'v1.a.b.c', cookieNonce: nonce }))
      .rejects.toMatchObject({ code: 'bad_state' });

    tick(11 * 60 * 1000);
    await expect(service.completeConnect({ platform: 'tiktok', code: 'c', state, cookieNonce: nonce }))
      .rejects.toMatchObject({ code: 'expired_state' });
  });

  it('only lets creators connect', async () => {
    const { service } = setup();
    await expect(service.startConnect(DEVELOPER, 'tiktok')).rejects.toMatchObject({ code: 'not_creator' });
  });

  it('will not attach an account already linked to another creator', async () => {
    const { service } = setup();
    await connect(service, 'tiktok', CREATOR);
    await expect(connect(service, 'tiktok', OTHER_CREATOR)).rejects.toMatchObject({ code: 'already_linked' });
  });

  it('reports no platforms and refuses to connect without an encryption key', async () => {
    const { service } = setup({ noKey: true });
    expect(service.availablePlatforms()).toEqual([]);
    await expect(service.startConnect(CREATOR, 'tiktok')).rejects.toBeInstanceOf(SocialError);
  });
});

describe('syncing and disconnecting', () => {
  it('refreshes an expiring TikTok token before reading', async () => {
    const { service, store, tick } = setup();
    const account = await connect(service, 'tiktok');
    tick(24 * 60 * 60 * 1000);
    await service.syncOwnAccount(CREATOR, account.id);
    expect(unseal(store.tokens.get(account.id).access_token_enc, KEY)).toBe('tt-access-refresh_token');
    expect(store.metrics).toHaveLength(2);
  });

  it('marks the account for reconnection when the platform revokes the grant', async () => {
    const { service, store, tick } = setup({ failRefresh: true });
    const account = await connect(service, 'tiktok');
    tick(24 * 60 * 60 * 1000);
    await expect(service.syncOwnAccount(CREATOR, account.id)).rejects.toMatchObject({ code: 'needs_reauth' });
    expect(store.accounts.get(account.id).status).toBe('needs_reauth');
  });

  it('does not let one creator sync or disconnect another creator\'s account', async () => {
    const { service } = setup();
    const account = await connect(service, 'tiktok');
    await expect(service.syncOwnAccount(OTHER_CREATOR, account.id)).rejects.toMatchObject({ code: 'not_found' });
    await expect(service.disconnect(OTHER_CREATOR, account.id)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('revokes at the platform and forgets the tokens on disconnect', async () => {
    const { service, store, fetchImpl } = setup();
    const account = await connect(service, 'tiktok');
    await service.disconnect(CREATOR, account.id);
    expect(store.accounts.size).toBe(0);
    expect(store.tokens.size).toBe(0);
    expect(fetchImpl.calls.some((c) => c.url.includes('/v2/oauth/revoke/'))).toBe(true);
  });
});

describe('routes', () => {
  let server;
  let base;
  let ctx;

  beforeAll(async () => {
    ctx = setup();
    const app = express();
    app.use(express.json());
    const authenticate = (req, res, next) => {
      const id = req.headers.authorization?.replace('Bearer ', '');
      if (!id) return res.status(401).json({ success: false });
      req.caller = { id };
      return next();
    };
    registerSocialRoutes(app, {
      authenticate,
      service: ctx.service,
      appBaseUrl: 'https://airhouse.test',
      secureCookies: true,
    });
    await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
    base = `http://127.0.0.1:${server.address().port}`;
  });

  afterAll(() => new Promise((resolve) => server.close(resolve)));

  it('runs the whole connect round trip with the nonce cookie', async () => {
    const start = await fetch(`${base}/api/social/tiktok/connect`, {
      method: 'POST', headers: { Authorization: `Bearer ${CREATOR}` },
    });
    expect(start.status).toBe(200);
    const { url } = await start.json();
    const cookie = start.headers.get('set-cookie');
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(cookie).toMatch(/Secure/);

    const nonce = readCookie({ headers: { cookie: cookie.split(';')[0] } }, NONCE_COOKIE);
    const state = new URL(url).searchParams.get('state');

    const back = await fetch(`${base}/api/social/tiktok/callback?code=abc&state=${encodeURIComponent(state)}`, {
      redirect: 'manual', headers: { Cookie: `${NONCE_COOKIE}=${nonce}` },
    });
    expect(back.status).toBe(303);
    expect(back.headers.get('location')).toBe(
      'https://airhouse.test/creator/settings?social=tiktok&result=connected#connected-accounts',
    );
  });

  it('sends the creator back with a reason when the cookie is missing', async () => {
    const start = await fetch(`${base}/api/social/youtube/connect`, {
      method: 'POST', headers: { Authorization: `Bearer ${CREATOR}` },
    });
    const { url } = await start.json();
    const state = new URL(url).searchParams.get('state');
    const back = await fetch(`${base}/api/social/youtube/callback?code=abc&state=${encodeURIComponent(state)}`, {
      redirect: 'manual',
    });
    expect(back.headers.get('location')).toContain('result=error&reason=nonce_mismatch');
  });

  it('handles a creator who declines on the platform', async () => {
    const back = await fetch(`${base}/api/social/instagram/callback?error=access_denied`, { redirect: 'manual' });
    expect(back.headers.get('location')).toContain('result=error&reason=denied');
  });

  it('requires sign-in, a known platform and a creator role', async () => {
    expect((await fetch(`${base}/api/social/tiktok/connect`, { method: 'POST' })).status).toBe(401);
    expect((await fetch(`${base}/api/social/myspace/connect`, {
      method: 'POST', headers: { Authorization: `Bearer ${CREATOR}` },
    })).status).toBe(404);
    expect((await fetch(`${base}/api/social/tiktok/connect`, {
      method: 'POST', headers: { Authorization: `Bearer ${DEVELOPER}` },
    })).status).toBe(403);
  });

  it('lists the platforms that are configured', async () => {
    const res = await fetch(`${base}/api/social/platforms`, { headers: { Authorization: `Bearer ${CREATOR}` } });
    const body = await res.json();
    expect(body.platforms.map((p) => p.id).sort()).toEqual(['instagram', 'tiktok', 'youtube']);
  });
});
