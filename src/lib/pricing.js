/**
 * Creator rate cards and checkout pricing.
 *
 * A creator prices their own deliverables (platform + type). That price is
 * NET: exactly what the creator is paid. A developer sees each line with the
 * platform share added on top, developerPriceCents(net, rate), where rate is
 * platform_fee_rate (set by a super admin in Settings; 2.7% by default).
 *
 * The server prices checkout itself from the live rate card with the same
 * formula (developer_price_cents() in supabase/migrations/044), so what this
 * file shows is a preview: a price written onto a cart line is never trusted.
 */

import { supabase } from './supabase'

export const PLATFORM_FEE_RATE = 0.027

export const PLATFORMS = [
  { value: 'instagram', label: 'Instagram' },
  { value: 'tiktok', label: 'TikTok' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'x', label: 'X' },
  { value: 'other', label: 'Other' },
]

export const DELIVERABLE_TYPES = [
  { value: 'reel', label: 'Reel' },
  { value: 'story', label: 'Story' },
  { value: 'feed_post', label: 'Feed Post' },
  { value: 'carousel', label: 'Carousel' },
  { value: 'video', label: 'Video' },
  { value: 'short', label: 'Short' },
  { value: 'live_stream', label: 'Live Stream' },
  { value: 'bundle', label: 'Bundle' },
  { value: 'other', label: 'Other' },
]

/**
 * What a developer pays, in cents, for a line the creator prices at netCents.
 * Rounds up so the creator never receives less than their price.
 */
export function developerPriceCents(netCents, feeRate = PLATFORM_FEE_RATE) {
  const net = Math.max(Math.round(Number(netCents) || 0), 0)
  const rate = Number(feeRate)
  if (!Number.isFinite(rate) || rate <= 0) return net
  if (rate >= 1) return net
  // Guard against float noise (e.g. 50000 / 0.973) pushing an exact result up a cent.
  return Math.ceil(Number((net / (1 - rate)).toFixed(6)))
}

/** Developer-facing total, in cents, for cart lines priced at the creator's net. */
export function cartDeveloperTotalCents(items, feeRate = PLATFORM_FEE_RATE) {
  return (items || []).reduce(
    (sum, item) => sum + (Number(item.quantity) || 0) * developerPriceCents(item.unit_price_cents, feeRate),
    0,
  )
}

/**
 * An assignment's budget as the developer sees it (rand). agreed_budget is
 * the creator's net; scale it by the campaign's own gross-to-net ratio so a
 * single-creator booking shows exactly what the developer pays.
 */
export function developerAssignmentBudget(agreedBudget, campaign) {
  const agreed = Number(agreedBudget)
  const total = Number(campaign?.total_budget)
  const net = Number(campaign?.creator_budget)
  if (!Number.isFinite(agreed) || agreed <= 0) return Number.isFinite(total) ? total : 0
  if (!Number.isFinite(total) || !Number.isFinite(net) || net <= 0 || total <= 0) return agreed
  if (Math.abs(agreed - net) < 0.005) return total
  return Math.round(agreed * (total / net) * 100) / 100
}

/** Split a subtotal (rand) into the platform's fee and the creator's share. */
export function computeCheckoutTotals(subtotal, feeRate = PLATFORM_FEE_RATE) {
  const sub = Number(subtotal) || 0
  const rate = Number.isFinite(Number(feeRate)) ? Number(feeRate) : PLATFORM_FEE_RATE
  const platformFee = Math.round(sub * rate * 100) / 100
  const creatorAmount = Math.round((sub - platformFee) * 100) / 100
  return { subtotal: sub, platformFee, creatorAmount, total: sub, feeRate: rate }
}

/** The signed-in creator's own rate card, including inactive rows. */
export async function listMyRateCard() {
  const { data: user } = await supabase.auth.getUser()
  const userId = user?.user?.id
  if (!userId) throw new Error('Not signed in')

  const { data, error } = await supabase
    .from('creator_rate_cards')
    .select('*')
    .eq('creator_id', userId)
    .order('platform', { ascending: true })
    .order('deliverable_type', { ascending: true })

  if (error) throw error
  return data || []
}

/** A creator's published (active) rate card, as seen by a developer. */
export async function listCreatorRateCard(creatorId) {
  const { data, error } = await supabase
    .from('creator_rate_cards')
    .select('*')
    .eq('creator_id', creatorId)
    .eq('is_active', true)
    .order('platform', { ascending: true })

  if (error) throw error
  return data || []
}

/** Create or update one rate-card line (platform + deliverable type is unique per creator). */
export async function upsertRateCardItem(item) {
  const { data: user } = await supabase.auth.getUser()
  const userId = user?.user?.id
  if (!userId) throw new Error('Not signed in')

  const priceRands = Number(item.unitPrice)
  if (!Number.isFinite(priceRands) || priceRands <= 0) {
    throw new Error('Price must be greater than zero')
  }

  const payload = {
    creator_id: userId,
    platform: item.platform,
    deliverable_type: item.deliverableType,
    label: item.label || `${item.platform} ${item.deliverableType}`,
    description: item.description || null,
    unit_price_cents: Math.round(priceRands * 100),
    is_active: item.isActive !== false,
  }
  if (item.id) payload.id = item.id

  const { data, error } = await supabase
    .from('creator_rate_cards')
    .upsert(payload, { onConflict: 'creator_id,platform,deliverable_type' })
    .select()
    .single()

  if (error) throw error
  return data
}

export async function deleteRateCardItem(id) {
  const { error } = await supabase.from('creator_rate_cards').delete().eq('id', id)
  if (error) throw error
  return { success: true }
}

export default {
  PLATFORM_FEE_RATE,
  PLATFORMS,
  DELIVERABLE_TYPES,
  computeCheckoutTotals,
  developerPriceCents,
  cartDeveloperTotalCents,
  developerAssignmentBudget,
  listMyRateCard,
  listCreatorRateCard,
  upsertRateCardItem,
  deleteRateCardItem,
}
