import { supabase } from './supabase'

/** Read a platform setting. Returns the fallback if it is not configured. */
export async function getPlatformSetting(key, fallback = null) {
  const { data, error } = await supabase
    .from('platform_settings')
    .select('value')
    .eq('key', key)
    .maybeSingle()

  if (error || !data) return fallback
  return data.value
}

/** Change a platform setting. Super admins only, enforced in the database. */
export async function setPlatformSetting(key, value) {
  const { data, error } = await supabase.rpc('set_platform_setting', {
    p_key: key,
    p_value: JSON.stringify(value),
  })
  if (error) throw new Error(error.message?.replace(/^.*?:\s*/, '') || 'Could not change setting')
  clearFeeSettingsCache()
  return data
}

/** Whether new signups must complete the ID-document + selfie upload step. */
export async function getRequireIdentityVerification() {
  return Boolean(await getPlatformSetting('require_identity_verification', false))
}

/**
 * Fee terms and the creator-signup switch, as set by a super admin.
 *
 * Read through get_public_signup_settings(), which works before sign-in too
 * (the registration page needs it). The defaults are what the platform
 * charged before these became editable, and are used only if the read fails.
 */
export const DEFAULT_FEE_SETTINGS = Object.freeze({
  platformFeeRate: 0.027,
  payoutFeeRate: 0.03,
  payoutFeeFlat: 0,
  minPayoutAmount: 100,
  allowCreatorSignups: true,
})

let cached = null
let inflight = null

export function clearFeeSettingsCache() {
  cached = null
  inflight = null
}

function toNumber(value, fallback) {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

export function normaliseFeeSettings(raw) {
  const d = DEFAULT_FEE_SETTINGS
  if (!raw || typeof raw !== 'object') return { ...d }
  return {
    platformFeeRate: toNumber(raw.platform_fee_rate, d.platformFeeRate),
    payoutFeeRate: toNumber(raw.payout_fee_rate, d.payoutFeeRate),
    payoutFeeFlat: toNumber(raw.payout_fee_flat, d.payoutFeeFlat),
    minPayoutAmount: toNumber(raw.min_payout_amount, d.minPayoutAmount),
    allowCreatorSignups: raw.allow_creator_signups !== false,
  }
}

export async function getFeeSettings({ fresh = false } = {}) {
  if (cached && !fresh) return cached
  if (inflight && !fresh) return inflight
  inflight = (async () => {
    try {
      const { data, error } = await supabase.rpc('get_public_signup_settings')
      if (error) throw error
      cached = normaliseFeeSettings(data)
    } catch {
      cached = { ...DEFAULT_FEE_SETTINGS }
    } finally {
      inflight = null
    }
    return cached
  })()
  return inflight
}

/** 0.027 -> "2.7%", 0.1 -> "10%". */
export function formatRate(rate) {
  const pct = Math.round(Number(rate || 0) * 100000) / 1000
  return `${pct}%`
}

/** Payout fee for a gross amount, matching request_creator_payout(). */
export function computePayoutFee(amount, settings = DEFAULT_FEE_SETTINGS) {
  const gross = Number(amount) || 0
  if (gross <= 0) return 0
  return Math.round((gross * settings.payoutFeeRate + settings.payoutFeeFlat) * 100) / 100
}

/** "3%", "3% + R5", or "R5" for display. */
export function describePayoutFee(settings = DEFAULT_FEE_SETTINGS) {
  const parts = []
  if (settings.payoutFeeRate > 0) parts.push(formatRate(settings.payoutFeeRate))
  if (settings.payoutFeeFlat > 0) parts.push(`R${settings.payoutFeeFlat.toLocaleString('en-ZA')}`)
  return parts.length ? parts.join(' + ') : 'No fee'
}
