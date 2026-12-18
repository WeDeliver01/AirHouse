/**
 * Persistence for connected social accounts, through the service-role
 * client. The browser can read creator_social_accounts under RLS but cannot
 * write it, and cannot touch creator_social_tokens at all: every write in
 * this feature happens here.
 */

import { createClient } from '@supabase/supabase-js';
import { config } from '../config.js';

let client = null;

function db() {
  if (!client) {
    if (!config.supabaseUrl || !config.supabaseServiceRoleKey) {
      throw new Error('Social accounts need SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
    }
    client = createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}

function check({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}

export const supabaseStore = {
  async getProfileRole(userId) {
    const data = check(await db().from('profiles').select('role').eq('id', userId).maybeSingle());
    return data?.role || null;
  },

  async findAccountByProvider(platform, providerAccountId) {
    return check(await db()
      .from('creator_social_accounts')
      .select('*')
      .eq('platform', platform)
      .eq('provider_account_id', providerAccountId)
      .maybeSingle());
  },

  async upsertAccount(row) {
    return check(await db()
      .from('creator_social_accounts')
      .upsert(row, { onConflict: 'creator_id,platform' })
      .select()
      .single());
  },

  async getAccount(id) {
    return check(await db().from('creator_social_accounts').select('*').eq('id', id).maybeSingle());
  },

  async updateAccount(id, patch) {
    return check(await db()
      .from('creator_social_accounts')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .maybeSingle());
  },

  async deleteAccount(id) {
    check(await db().from('creator_social_accounts').delete().eq('id', id));
  },

  async getTokens(accountId) {
    return check(await db().from('creator_social_tokens').select('*').eq('account_id', accountId).maybeSingle());
  },

  async saveTokens(row) {
    check(await db()
      .from('creator_social_tokens')
      .upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: 'account_id' }));
  },

  async insertMetrics(row) {
    check(await db().from('creator_social_metrics').insert(row));
  },

  async listStaleAccounts(beforeIso, limit) {
    return check(await db()
      .from('creator_social_accounts')
      .select('id, last_synced_at')
      .eq('status', 'active')
      .or(`last_synced_at.is.null,last_synced_at.lt.${beforeIso}`)
      .order('last_synced_at', { ascending: true, nullsFirst: true })
      .limit(limit)) || [];
  },
};
