/**
 * The three platforms a creator can connect, behind one shape:
 *
 *   authorizeUrl({ state, redirectUri, codeChallenge }) -> string
 *   exchangeCode({ code, redirectUri, codeVerifier })   -> tokens
 *   refresh(tokens)                                     -> tokens
 *   needsRefresh(tokens, now)                           -> boolean
 *   fetchSnapshot(accessToken)                          -> { account, stats, raw }
 *   revoke(tokens)                                      -> void (best effort)
 *
 * tokens = { accessToken, refreshToken, accessExpiresAt, refreshExpiresAt, scopes }
 *
 * Only read scopes are requested anywhere: AirHouse reads a creator's public
 * profile, audience size and recent-post performance, and can never post,
 * message or change anything on their account.
 *
 * Every network call goes through the injected `fetch`, so the tests can run
 * the full flow against canned responses.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** A failure from a platform's API. `reauth` means the creator must reconnect. */
export class ProviderError extends Error {
  constructor(message, { status = 0, reauth = false, detail = null } = {}) {
    super(message);
    this.name = 'ProviderError';
    this.status = status;
    this.reauth = reauth;
    this.detail = detail;
  }
}

function expiresAt(seconds, now = Date.now()) {
  const n = Number(seconds);
  return Number.isFinite(n) && n > 0 ? new Date(now + n * 1000).toISOString() : null;
}

function toInt(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : null;
}

function round(value, places) {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  const f = 10 ** places;
  return Math.round(value * f) / f;
}

function average(items, pick) {
  const values = items
    .map(pick)
    .filter((v) => v !== null && v !== undefined && v !== '')
    .map(Number)
    .filter(Number.isFinite);
  if (!values.length) return null;
  return values.reduce((s, v) => s + v, 0) / values.length;
}

/**
 * Turn a platform's raw numbers into the columns creator_social_accounts
 * stores. Engagement rate is (average likes + average comments) / followers
 * on every platform, so the numbers are comparable between them.
 */
export function summarise({ followers, following, mediaCount, totalViews, recent = [], views28d, reach28d }) {
  const avgViews = average(recent, (m) => m.views);
  const avgLikes = average(recent, (m) => m.likes);
  const avgComments = average(recent, (m) => m.comments);
  const f = toInt(followers);
  const engagement = f && f > 0 && (avgLikes !== null || avgComments !== null)
    ? ((avgLikes || 0) + (avgComments || 0)) / f
    : null;

  return {
    followers_count: f,
    following_count: toInt(following),
    media_count: toInt(mediaCount),
    total_views: toInt(totalViews),
    avg_views: round(avgViews, 2),
    avg_likes: round(avgLikes, 2),
    avg_comments: round(avgComments, 2),
    engagement_rate: round(engagement, 5),
    views_28d: toInt(views28d),
    reach_28d: toInt(reach28d),
  };
}

function makeHttp(fetchImpl) {
  return async function http(url, { method = 'GET', headers = {}, form, json, label } = {}) {
    const init = { method, headers: { Accept: 'application/json', ...headers } };
    if (form) {
      init.body = new URLSearchParams(form).toString();
      init.headers['Content-Type'] = 'application/x-www-form-urlencoded';
    } else if (json) {
      init.body = JSON.stringify(json);
      init.headers['Content-Type'] = 'application/json';
    }

    let res;
    try {
      res = await fetchImpl(url, init);
    } catch (error) {
      throw new ProviderError(`${label || 'Request'} failed: ${error.message}`);
    }

    const text = await res.text();
    let body = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = { raw: text.slice(0, 200) };
    }

    // Every platform reports a dead or revoked grant its own way.
    const errCode = body?.error?.code ?? body?.error;
    const reauth = res.status === 401
      || errCode === 'invalid_grant'
      || errCode === 'access_token_invalid'
      || errCode === 'invalid_token'
      || (body?.error?.type === 'OAuthException' && [190, 102, 10].includes(Number(body?.error?.code)))
      || body?.error_type === 'OAuthException';

    const tiktokError = body?.error && typeof body.error === 'object' && body.error.code && body.error.code !== 'ok';

    if (!res.ok || tiktokError || (body?.error && typeof body.error === 'string')) {
      const message = body?.error_description
        || body?.error?.message
        || body?.error_message
        || (typeof body?.error === 'string' ? body.error : null)
        || `HTTP ${res.status}`;
      throw new ProviderError(`${label || 'Request'} failed: ${message}`, {
        status: res.status,
        reauth,
        detail: body,
      });
    }

    return body;
  };
}

// ---------------------------------------------------------------------------
// Instagram (Instagram API with Instagram Login: professional accounts)
// ---------------------------------------------------------------------------

function instagram(cfg, http, clock = Date.now) {
  const graph = `https://graph.instagram.com/${cfg.graphVersion}`;
  const scopes = ['instagram_business_basic', 'instagram_business_manage_insights'];

  const toTokens = (body, now = clock()) => ({
    accessToken: body.access_token,
    refreshToken: null,
    accessExpiresAt: expiresAt(body.expires_in, now),
    refreshExpiresAt: null,
    scopes,
  });

  return {
    id: 'instagram',
    label: 'Instagram',
    usesPkce: false,
    scopes,

    authorizeUrl({ state, redirectUri }) {
      const q = new URLSearchParams({
        client_id: cfg.clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: scopes.join(','),
        state,
      });
      return `https://www.instagram.com/oauth/authorize?${q}`;
    },

    async exchangeCode({ code, redirectUri }) {
      const short = await http('https://api.instagram.com/oauth/access_token', {
        method: 'POST',
        label: 'Instagram sign-in',
        form: {
          client_id: cfg.clientId,
          client_secret: cfg.clientSecret,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
          code,
        },
      });
      const shortToken = short?.access_token || short?.data?.[0]?.access_token;
      if (!shortToken) throw new ProviderError('Instagram did not return a token');

      // Short-lived tokens last an hour; swap for the 60-day one.
      const long = await http(
        `https://graph.instagram.com/access_token?${new URLSearchParams({
          grant_type: 'ig_exchange_token',
          client_secret: cfg.clientSecret,
          access_token: shortToken,
        })}`,
        { label: 'Instagram token exchange' },
      );
      return toTokens(long);
    },

    needsRefresh(tokens, now = clock()) {
      if (!tokens.accessExpiresAt) return false;
      return new Date(tokens.accessExpiresAt).getTime() - now < 7 * DAY_MS;
    },

    async refresh(tokens) {
      const body = await http(
        `https://graph.instagram.com/refresh_access_token?${new URLSearchParams({
          grant_type: 'ig_refresh_token',
          access_token: tokens.accessToken,
        })}`,
        { label: 'Instagram token refresh' },
      );
      return toTokens(body);
    },

    async fetchSnapshot(accessToken) {
      const auth = (params) => new URLSearchParams({ ...params, access_token: accessToken });

      const me = await http(`${graph}/me?${auth({
        fields: 'user_id,username,name,profile_picture_url,followers_count,follows_count,media_count',
      })}`, { label: 'Instagram profile' });

      const media = await http(`${graph}/me/media?${auth({
        fields: 'id,like_count,comments_count,timestamp,media_product_type',
        limit: '25',
      })}`, { label: 'Instagram media' }).catch(() => ({ data: [] }));

      // Account-level insights. Optional: newer or small accounts may not
      // have them, and that must not fail the whole sync.
      let views28d = null;
      let reach28d = null;
      try {
        const until = Math.floor(clock() / 1000);
        const since = until - 28 * 24 * 60 * 60;
        const insights = await http(`${graph}/me/insights?${auth({
          metric: 'reach,views',
          period: 'day',
          metric_type: 'total_value',
          since: String(since),
          until: String(until),
        })}`, { label: 'Instagram insights' });
        for (const m of insights?.data || []) {
          const value = m?.total_value?.value;
          if (m.name === 'views') views28d = value;
          if (m.name === 'reach') reach28d = value;
        }
      } catch {
        // Left null.
      }

      const recent = (media?.data || []).map((m) => ({
        likes: m.like_count,
        comments: m.comments_count,
      }));

      return {
        account: {
          providerAccountId: String(me.user_id || me.id),
          username: me.username || null,
          displayName: me.name || me.username || null,
          profileUrl: me.username ? `https://www.instagram.com/${me.username}` : null,
          avatarUrl: me.profile_picture_url || null,
        },
        stats: summarise({
          followers: me.followers_count,
          following: me.follows_count,
          mediaCount: me.media_count,
          recent,
          views28d,
          reach28d,
        }),
        raw: { profile: me, recent_media: recent.length },
      };
    },

    async revoke() {
      // Instagram has no token revocation endpoint; the creator removes the
      // app from their Instagram settings. Deleting our copy is what we can do.
    },
  };
}

// ---------------------------------------------------------------------------
// TikTok (Login Kit v2 + Display API)
// ---------------------------------------------------------------------------

function tiktok(cfg, http, clock = Date.now) {
  const scopes = ['user.info.basic', 'user.info.profile', 'user.info.stats', 'video.list'];

  const toTokens = (body, now = clock()) => ({
    accessToken: body.access_token,
    refreshToken: body.refresh_token || null,
    accessExpiresAt: expiresAt(body.expires_in, now),
    refreshExpiresAt: expiresAt(body.refresh_expires_in, now),
    scopes: body.scope ? String(body.scope).split(',') : scopes,
  });

  return {
    id: 'tiktok',
    label: 'TikTok',
    usesPkce: false,
    scopes,

    authorizeUrl({ state, redirectUri }) {
      const q = new URLSearchParams({
        client_key: cfg.clientId,
        scope: scopes.join(','),
        response_type: 'code',
        redirect_uri: redirectUri,
        state,
      });
      return `https://www.tiktok.com/v2/auth/authorize/?${q}`;
    },

    async exchangeCode({ code, redirectUri }) {
      const body = await http('https://open.tiktokapis.com/v2/oauth/token/', {
        method: 'POST',
        label: 'TikTok sign-in',
        form: {
          client_key: cfg.clientId,
          client_secret: cfg.clientSecret,
          code,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
        },
      });
      if (!body?.access_token) throw new ProviderError('TikTok did not return a token');
      return toTokens(body);
    },

    needsRefresh(tokens, now = clock()) {
      if (!tokens.accessExpiresAt) return false;
      return new Date(tokens.accessExpiresAt).getTime() - now < 10 * 60 * 1000;
    },

    async refresh(tokens) {
      if (!tokens.refreshToken) throw new ProviderError('No TikTok refresh token', { reauth: true });
      const body = await http('https://open.tiktokapis.com/v2/oauth/token/', {
        method: 'POST',
        label: 'TikTok token refresh',
        form: {
          client_key: cfg.clientId,
          client_secret: cfg.clientSecret,
          grant_type: 'refresh_token',
          refresh_token: tokens.refreshToken,
        },
      });
      return toTokens(body);
    },

    async fetchSnapshot(accessToken) {
      const headers = { Authorization: `Bearer ${accessToken}` };
      const fields = 'open_id,avatar_url,display_name,username,profile_deep_link,follower_count,following_count,likes_count,video_count';
      const info = await http(`https://open.tiktokapis.com/v2/user/info/?fields=${fields}`, {
        headers,
        label: 'TikTok profile',
      });
      const user = info?.data?.user || {};

      const list = await http(
        'https://open.tiktokapis.com/v2/video/list/?fields=id,view_count,like_count,comment_count,share_count,create_time',
        { method: 'POST', headers, json: { max_count: 20 }, label: 'TikTok videos' },
      ).catch(() => ({ data: { videos: [] } }));

      const recent = (list?.data?.videos || []).map((v) => ({
        views: v.view_count,
        likes: v.like_count,
        comments: v.comment_count,
      }));

      return {
        account: {
          providerAccountId: String(user.open_id),
          username: user.username || null,
          displayName: user.display_name || user.username || null,
          profileUrl: user.profile_deep_link || (user.username ? `https://www.tiktok.com/@${user.username}` : null),
          avatarUrl: user.avatar_url || null,
        },
        stats: summarise({
          followers: user.follower_count,
          following: user.following_count,
          mediaCount: user.video_count,
          recent,
        }),
        raw: { profile: user, total_likes: user.likes_count ?? null, recent_videos: recent.length },
      };
    },

    async revoke(tokens) {
      await http('https://open.tiktokapis.com/v2/oauth/revoke/', {
        method: 'POST',
        label: 'TikTok revoke',
        form: { client_key: cfg.clientId, client_secret: cfg.clientSecret, token: tokens.accessToken },
      });
    },
  };
}

// ---------------------------------------------------------------------------
// YouTube (Google OAuth + Data API v3 + Analytics API v2)
// ---------------------------------------------------------------------------

function youtube(cfg, http, clock = Date.now) {
  const scopes = [
    'https://www.googleapis.com/auth/youtube.readonly',
    'https://www.googleapis.com/auth/yt-analytics.readonly',
  ];

  const toTokens = (body, previous = {}, now = clock()) => ({
    accessToken: body.access_token,
    // Google only returns a refresh token on the first consent; keep ours.
    refreshToken: body.refresh_token || previous.refreshToken || null,
    accessExpiresAt: expiresAt(body.expires_in, now),
    refreshExpiresAt: null,
    scopes: body.scope ? String(body.scope).split(' ') : scopes,
  });

  const isoDate = (d) => d.toISOString().slice(0, 10);

  return {
    id: 'youtube',
    label: 'YouTube',
    usesPkce: true,
    scopes,

    authorizeUrl({ state, redirectUri, codeChallenge }) {
      const q = new URLSearchParams({
        client_id: cfg.clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: scopes.join(' '),
        access_type: 'offline',
        prompt: 'consent',
        include_granted_scopes: 'true',
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
        state,
      });
      return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
    },

    async exchangeCode({ code, redirectUri, codeVerifier }) {
      const body = await http('https://oauth2.googleapis.com/token', {
        method: 'POST',
        label: 'YouTube sign-in',
        form: {
          code,
          client_id: cfg.clientId,
          client_secret: cfg.clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
          code_verifier: codeVerifier,
        },
      });
      return toTokens(body);
    },

    needsRefresh(tokens, now = clock()) {
      if (!tokens.accessExpiresAt) return true;
      return new Date(tokens.accessExpiresAt).getTime() - now < 5 * 60 * 1000;
    },

    async refresh(tokens) {
      if (!tokens.refreshToken) throw new ProviderError('No YouTube refresh token', { reauth: true });
      const body = await http('https://oauth2.googleapis.com/token', {
        method: 'POST',
        label: 'YouTube token refresh',
        form: {
          client_id: cfg.clientId,
          client_secret: cfg.clientSecret,
          grant_type: 'refresh_token',
          refresh_token: tokens.refreshToken,
        },
      });
      return toTokens(body, tokens);
    },

    async fetchSnapshot(accessToken) {
      const headers = { Authorization: `Bearer ${accessToken}` };
      const api = 'https://www.googleapis.com/youtube/v3';

      const channels = await http(`${api}/channels?part=snippet,statistics,contentDetails&mine=true`, {
        headers,
        label: 'YouTube channel',
      });
      const channel = channels?.items?.[0];
      if (!channel) throw new ProviderError('This Google account has no YouTube channel');

      const stats = channel.statistics || {};
      const snippet = channel.snippet || {};

      let recent = [];
      const uploads = channel.contentDetails?.relatedPlaylists?.uploads;
      if (uploads) {
        try {
          const items = await http(
            `${api}/playlistItems?part=contentDetails&maxResults=20&playlistId=${encodeURIComponent(uploads)}`,
            { headers, label: 'YouTube uploads' },
          );
          const ids = (items?.items || []).map((i) => i.contentDetails?.videoId).filter(Boolean);
          if (ids.length) {
            const videos = await http(`${api}/videos?part=statistics&id=${ids.join(',')}`, {
              headers,
              label: 'YouTube videos',
            });
            recent = (videos?.items || []).map((v) => ({
              views: v.statistics?.viewCount,
              likes: v.statistics?.likeCount,
              comments: v.statistics?.commentCount,
            }));
          }
        } catch {
          // Recent-video averages are left empty.
        }
      }

      let views28d = null;
      try {
        const end = new Date();
        const start = new Date(end.getTime() - 28 * DAY_MS);
        const report = await http(
          `https://youtubeanalytics.googleapis.com/v2/reports?${new URLSearchParams({
            ids: 'channel==MINE',
            startDate: isoDate(start),
            endDate: isoDate(end),
            metrics: 'views',
          })}`,
          { headers, label: 'YouTube analytics' },
        );
        views28d = report?.rows?.[0]?.[0] ?? null;
      } catch {
        // Left null.
      }

      const handle = snippet.customUrl || null;
      return {
        account: {
          providerAccountId: String(channel.id),
          username: handle ? handle.replace(/^@/, '') : null,
          displayName: snippet.title || null,
          profileUrl: handle ? `https://www.youtube.com/${handle.startsWith('@') ? handle : `@${handle}`}` : `https://www.youtube.com/channel/${channel.id}`,
          avatarUrl: snippet.thumbnails?.default?.url || null,
        },
        stats: summarise({
          followers: stats.hiddenSubscriberCount ? null : stats.subscriberCount,
          mediaCount: stats.videoCount,
          totalViews: stats.viewCount,
          recent,
          views28d,
        }),
        raw: { statistics: stats, recent_videos: recent.length },
      };
    },

    async revoke(tokens) {
      const token = tokens.refreshToken || tokens.accessToken;
      await http(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, {
        method: 'POST',
        label: 'YouTube revoke',
        form: {},
      });
    },
  };
}

const FACTORIES = { instagram, tiktok, youtube };

export const PLATFORM_IDS = Object.keys(FACTORIES);

/**
 * Build the providers that are configured. A platform without both a client
 * id and secret is simply absent, and the UI shows it as unavailable. `clock`
 * stamps token expiry; pass the same one the service uses.
 */
export function buildProviders(socialConfig, fetchImpl = globalThis.fetch, clock = Date.now) {
  const http = makeHttp(fetchImpl);
  const providers = {};
  for (const id of PLATFORM_IDS) {
    const cfg = socialConfig?.[id];
    if (cfg?.clientId && cfg?.clientSecret) providers[id] = FACTORIES[id](cfg, http, clock);
  }
  return providers;
}
