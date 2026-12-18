/**
 * Creators' connected Instagram, TikTok and YouTube accounts.
 *
 * Reads go straight to Supabase (RLS shows a creator only their own rows;
 * developers read the public numbers through creator_verified_stats).
 * Anything that needs the platform's token -- connecting, refreshing,
 * disconnecting -- goes through the server at /api/social.
 */

import { supabase } from './supabase'

export const SOCIAL_PLATFORMS = [
  { id: 'instagram', label: 'Instagram', icon: 'photo_camera', note: 'Business or Creator account' },
  { id: 'tiktok', label: 'TikTok', icon: 'music_note', note: 'Any TikTok account' },
  { id: 'youtube', label: 'YouTube', icon: 'smart_display', note: 'Your YouTube channel' },
]

export const platformLabel = (id) => SOCIAL_PLATFORMS.find((p) => p.id === id)?.label || id

/** Why a connection attempt came back unsuccessful, in the creator's terms. */
export const CONNECT_ERRORS = {
  denied: 'You cancelled the connection on the platform. Nothing was linked.',
  already_linked: 'That account is already connected to another AirHouse creator.',
  nonce_mismatch: 'Please start the connection from this page, in this browser, and try again.',
  expired_state: 'The connection took too long. Please try again.',
  bad_state: 'That connection link was not valid. Please try again.',
  not_creator: 'Only creator accounts can connect social profiles.',
  platform_unavailable: 'That platform is not available yet.',
}

async function api(path, { method = 'GET' } = {}) {
  const { data } = await supabase.auth.getSession()
  const token = data?.session?.access_token
  const res = await fetch(`/api/social${path}`, {
    method,
    credentials: 'same-origin',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  let body = null
  try {
    body = await res.json()
  } catch {
    // Non-JSON error page.
  }
  if (!res.ok || body?.success === false) {
    const err = new Error(body?.error || `Request failed (${res.status})`)
    err.code = body?.code || null
    throw err
  }
  return body
}

/** Platform ids the server can connect right now. */
export async function listAvailablePlatforms() {
  try {
    const body = await api('/platforms')
    return (body.platforms || []).map((p) => p.id)
  } catch {
    return []
  }
}

export async function listMyAccounts() {
  const { data, error } = await supabase
    .from('creator_social_accounts')
    .select('*')
    .order('platform', { ascending: true })
  if (error) throw error
  return data || []
}

/** Leaves the page for the platform's consent screen. */
export async function startConnect(platform) {
  const body = await api(`/${platform}/connect`, { method: 'POST' })
  window.location.assign(body.url)
}

export async function syncAccount(accountId) {
  const body = await api(`/accounts/${accountId}/sync`, { method: 'POST' })
  return body.account
}

export async function disconnectAccount(accountId) {
  await api(`/accounts/${accountId}/disconnect`, { method: 'POST' })
}

/** The verified, public numbers for one creator (developer/admin view). */
export async function getVerifiedStats(creatorId) {
  const { data, error } = await supabase
    .from('creator_verified_stats')
    .select('*')
    .eq('creator_id', creatorId)
  if (error) return []
  return data || []
}

/** Verified stats for many creators at once, keyed by creator id. */
export async function getVerifiedStatsMap(creatorIds) {
  const ids = [...new Set((creatorIds || []).filter(Boolean))]
  if (!ids.length) return {}
  const { data, error } = await supabase
    .from('creator_verified_stats')
    .select('creator_id, platform, followers_count, engagement_rate')
    .in('creator_id', ids)
  if (error || !data) return {}
  return data.reduce((map, row) => {
    if (!map[row.creator_id]) map[row.creator_id] = []
    map[row.creator_id].push(row)
    return map
  }, {})
}

export function compactNumber(n) {
  if (n === null || n === undefined) return '–'
  return new Intl.NumberFormat('en-ZA', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(n))
}

export function formatEngagement(rate) {
  if (rate === null || rate === undefined) return '–'
  return `${(Number(rate) * 100).toFixed(1)}%`
}
