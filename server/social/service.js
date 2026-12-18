/**
 * Connect, sync and disconnect a creator's social accounts.
 *
 * Connecting is the standard authorization-code flow, with the platform's
 * consent screen in between:
 *
 *   1. startConnect(): the signed-in creator asks for a platform. We seal
 *      { creator, platform, nonce, PKCE verifier, expiry } into `state`, hand
 *      back the platform's consent URL, and the route also sets the nonce in
 *      an HttpOnly cookie.
 *   2. The creator approves on the platform, which redirects to our
 *      callback with `code` and `state`.
 *   3. completeConnect(): unseal `state`, require the cookie's nonce to
 *      match (so a consent link started by someone else cannot attach the
 *      victim's account to the attacker's profile), swap the code for tokens,
 *      read the profile and stats, and store the account with its tokens
 *      sealed.
 *
 * After that, syncAccount() refreshes the tokens when they are close to
 * expiry and records a fresh snapshot. A grant the platform no longer
 * honours marks the account `needs_reauth` rather than failing silently.
 */

import { ProviderError } from './providers.js';
import { pkcePair, randomNonce, safeEqual, seal, sealJson, unseal, unsealJson } from './tokenCrypto.js';

export const STATE_TTL_MS = 10 * 60 * 1000;

export class SocialError extends Error {
  constructor(message, code, status = 400) {
    super(message);
    this.name = 'SocialError';
    this.code = code;
    this.status = status;
  }
}

export function createSocialService({ providers, store, key, redirectBaseUrl, now = () => Date.now() }) {
  const enabled = Boolean(key);

  function provider(platform) {
    const p = enabled ? providers[platform] : null;
    if (!p) throw new SocialError('That platform is not available yet.', 'platform_unavailable', 404);
    return p;
  }

  const redirectUri = (platform) => `${redirectBaseUrl}/api/social/${platform}/callback`;

  function sealTokens(accountId, tokens) {
    return {
      account_id: accountId,
      access_token_enc: seal(tokens.accessToken, key),
      refresh_token_enc: tokens.refreshToken ? seal(tokens.refreshToken, key) : null,
      access_expires_at: tokens.accessExpiresAt,
      refresh_expires_at: tokens.refreshExpiresAt,
    };
  }

  function openTokens(row) {
    if (!row) return null;
    const accessToken = unseal(row.access_token_enc, key);
    if (!accessToken) return null;
    return {
      accessToken,
      refreshToken: row.refresh_token_enc ? unseal(row.refresh_token_enc, key) : null,
      accessExpiresAt: row.access_expires_at,
      refreshExpiresAt: row.refresh_expires_at,
    };
  }

  function snapshotColumns(snapshot) {
    const nowIso = new Date(now()).toISOString();
    return {
      username: snapshot.account.username,
      display_name: snapshot.account.displayName,
      profile_url: snapshot.account.profileUrl,
      avatar_url: snapshot.account.avatarUrl,
      ...snapshot.stats,
      status: 'active',
      last_error: null,
      last_synced_at: nowIso,
    };
  }

  async function recordMetrics(account, snapshot) {
    const s = snapshot.stats;
    await store.insertMetrics({
      account_id: account.id,
      creator_id: account.creator_id,
      platform: account.platform,
      captured_at: new Date(now()).toISOString(),
      followers_count: s.followers_count,
      media_count: s.media_count,
      avg_views: s.avg_views,
      avg_likes: s.avg_likes,
      avg_comments: s.avg_comments,
      engagement_rate: s.engagement_rate,
      views_28d: s.views_28d,
      reach_28d: s.reach_28d,
      raw: snapshot.raw || {},
    });
  }

  return {
    enabled,

    /** Platforms creators can connect right now. */
    availablePlatforms() {
      if (!enabled) return [];
      return Object.values(providers).map((p) => ({ id: p.id, label: p.label, scopes: p.scopes }));
    },

    async startConnect(creatorId, platform) {
      const p = provider(platform);
      const role = await store.getProfileRole(creatorId);
      if (role !== 'creator') {
        throw new SocialError('Only creator accounts can connect social profiles.', 'not_creator', 403);
      }

      const nonce = randomNonce();
      const pkce = p.usesPkce ? pkcePair() : null;
      const state = sealJson({
        c: creatorId,
        p: platform,
        n: nonce,
        v: pkce?.verifier || null,
        e: now() + STATE_TTL_MS,
      }, key);

      return {
        url: p.authorizeUrl({ state, redirectUri: redirectUri(platform), codeChallenge: pkce?.challenge }),
        nonce,
      };
    },

    async completeConnect({ platform, code, state, cookieNonce }) {
      const p = provider(platform);

      const payload = unsealJson(state, key);
      if (!payload || payload.p !== platform) {
        throw new SocialError('This connection link is not valid. Please try again.', 'bad_state');
      }
      if (typeof payload.e !== 'number' || payload.e < now()) {
        throw new SocialError('This connection link has expired. Please try again.', 'expired_state');
      }
      if (!safeEqual(payload.n, cookieNonce)) {
        throw new SocialError(
          'Please start the connection from your AirHouse settings in this browser.',
          'nonce_mismatch',
          403,
        );
      }
      if (!code) throw new SocialError('The platform did not send an authorization code.', 'no_code');

      const role = await store.getProfileRole(payload.c);
      if (role !== 'creator') {
        throw new SocialError('Only creator accounts can connect social profiles.', 'not_creator', 403);
      }

      const tokens = await p.exchangeCode({ code, redirectUri: redirectUri(platform), codeVerifier: payload.v });
      const snapshot = await p.fetchSnapshot(tokens.accessToken);

      const owner = await store.findAccountByProvider(platform, snapshot.account.providerAccountId);
      if (owner && owner.creator_id !== payload.c) {
        throw new SocialError(
          `This ${p.label} account is already connected to another AirHouse creator.`,
          'already_linked',
          409,
        );
      }

      const account = await store.upsertAccount({
        creator_id: payload.c,
        platform,
        provider_account_id: snapshot.account.providerAccountId,
        scopes: tokens.scopes || p.scopes,
        connected_at: new Date(now()).toISOString(),
        ...snapshotColumns(snapshot),
      });

      await store.saveTokens(sealTokens(account.id, tokens));
      await recordMetrics(account, snapshot);
      return account;
    },

    async syncAccount(accountId) {
      const account = await store.getAccount(accountId);
      if (!account) throw new SocialError('Account not found.', 'not_found', 404);
      const p = provider(account.platform);

      let tokens = openTokens(await store.getTokens(accountId));
      if (!tokens) {
        await store.updateAccount(accountId, {
          status: 'needs_reauth',
          last_error: 'Stored credentials are no longer readable. Please reconnect.',
        });
        throw new SocialError('Please reconnect this account.', 'needs_reauth', 409);
      }

      try {
        if (p.needsRefresh(tokens, now())) {
          tokens = { ...tokens, ...(await p.refresh(tokens)) };
          await store.saveTokens(sealTokens(accountId, tokens));
        }
        const snapshot = await p.fetchSnapshot(tokens.accessToken);
        const updated = await store.updateAccount(accountId, snapshotColumns(snapshot));
        await recordMetrics(account, snapshot);
        return updated;
      } catch (error) {
        const reauth = error instanceof ProviderError && error.reauth;
        await store.updateAccount(accountId, {
          status: reauth ? 'needs_reauth' : 'error',
          last_error: String(error.message || 'Sync failed').slice(0, 300),
        });
        if (reauth) throw new SocialError('Please reconnect this account.', 'needs_reauth', 409);
        throw new SocialError('Could not refresh this account right now.', 'sync_failed', 502);
      }
    },

    async syncOwnAccount(creatorId, accountId) {
      const account = await store.getAccount(accountId);
      if (!account || account.creator_id !== creatorId) {
        throw new SocialError('Account not found.', 'not_found', 404);
      }
      return this.syncAccount(accountId);
    },

    async disconnect(creatorId, accountId) {
      const account = await store.getAccount(accountId);
      if (!account || account.creator_id !== creatorId) {
        throw new SocialError('Account not found.', 'not_found', 404);
      }

      // Revoke at the platform when we can; deleting our copy matters more,
      // so a failure here does not stop the disconnect.
      const p = enabled ? providers[account.platform] : null;
      const tokens = openTokens(await store.getTokens(accountId));
      if (p && tokens) {
        try {
          await p.revoke(tokens);
        } catch {
          // Best effort.
        }
      }

      await store.deleteAccount(accountId);
      return { success: true };
    },

    /** Background refresh of accounts not synced within `staleAfterMs`. */
    async syncStale({ staleAfterMs, limit = 25, log = () => {} }) {
      if (!enabled) return { synced: 0, failed: 0 };
      const before = new Date(now() - staleAfterMs).toISOString();
      const rows = await store.listStaleAccounts(before, limit);
      let synced = 0;
      let failed = 0;
      for (const row of rows) {
        try {
          await this.syncAccount(row.id);
          synced += 1;
        } catch (error) {
          failed += 1;
          log('warn', 'social_sync_failed', { accountId: row.id, code: error.code || null });
        }
      }
      return { synced, failed };
    },
  };
}
