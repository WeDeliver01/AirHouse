import { useCallback, useEffect, useMemo, useState } from 'react'
import { Percent } from 'lucide-react'
import { Button, Badge, Input } from '../../components/ui'
import { toast } from 'react-hot-toast'
import {
  computePayoutFee,
  getFeeSettings,
  setPlatformSetting,
} from '../../lib/platformSettings'
import { formatCurrency } from '../../lib/utils'

/** "2.7" (percent, as typed) <-> 0.027 (rate, as stored). */
const toPct = (rate) => String(Math.round(Number(rate) * 100000) / 1000)
const toRate = (pct) => Math.round(Number(pct) * 1000) / 100000

/**
 * The money terms a super admin controls:
 *
 *   - the default creator / platform split of every campaign payment
 *     (platform_fee_rate; a campaign can override it on the Campaigns page)
 *   - the payout fee, as a percentage and/or a flat amount per payout
 *   - the smallest payout a creator may request
 *
 * Every change goes through set_platform_setting(), which range-checks it
 * and writes an audit entry. A changed split applies to campaigns paid from
 * now on; money already paid is never recalculated.
 */
const FeesCard = () => {
  const [saved, setSaved] = useState(null)
  const [form, setForm] = useState(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    const s = await getFeeSettings({ fresh: true })
    setSaved(s)
    setForm({
      platformPct: toPct(s.platformFeeRate),
      payoutPct: toPct(s.payoutFeeRate),
      payoutFlat: String(s.payoutFeeFlat),
      minPayout: String(s.minPayoutAmount),
    })
  }, [])

  useEffect(() => { load() }, [load])

  const errors = useMemo(() => {
    if (!form) return {}
    const e = {}
    const n = (v) => (v === '' ? NaN : Number(v))
    if (!(n(form.platformPct) >= 0 && n(form.platformPct) <= 90)) e.platformPct = 'Between 0 and 90'
    if (!(n(form.payoutPct) >= 0 && n(form.payoutPct) <= 50)) e.payoutPct = 'Between 0 and 50'
    if (!(n(form.payoutFlat) >= 0 && n(form.payoutFlat) <= 10000)) e.payoutFlat = 'Between R0 and R10 000'
    if (!(n(form.minPayout) >= 1 && n(form.minPayout) <= 100000)) e.minPayout = 'Between R1 and R100 000'
    return e
  }, [form])

  if (!form || !saved) return null

  const next = {
    platformFeeRate: toRate(form.platformPct),
    payoutFeeRate: toRate(form.payoutPct),
    payoutFeeFlat: Number(form.payoutFlat),
    minPayoutAmount: Number(form.minPayout),
  }
  const changed = [
    ['platform_fee_rate', next.platformFeeRate, saved.platformFeeRate],
    ['payout_fee_rate', next.payoutFeeRate, saved.payoutFeeRate],
    ['payout_fee_flat', next.payoutFeeFlat, saved.payoutFeeFlat],
    ['min_payout_amount', next.minPayoutAmount, saved.minPayoutAmount],
  ].filter(([, a, b]) => Number(a) !== Number(b))

  const hasErrors = Object.keys(errors).length > 0
  const valid = !hasErrors

  // Worked examples so the admin sees what a change means in rand.
  const exampleCampaign = 10000
  const examplePayout = 1000
  const platformTake = valid ? exampleCampaign * next.platformFeeRate : 0
  const payoutFee = valid ? computePayoutFee(examplePayout, next) : 0

  const save = async () => {
    if (!valid || changed.length === 0) return
    setSaving(true)
    try {
      for (const [key, value] of changed) {
        await setPlatformSetting(key, value)
      }
      toast.success('Fees updated')
      await load()
    } catch (err) {
      toast.error(err.message || 'Could not update the fees')
      await load()
    } finally {
      setSaving(false)
    }
  }

  const field = (key) => ({
    value: form[key],
    onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })),
    error: errors[key],
  })

  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-md">
      <div className="flex items-center gap-2 mb-2">
        <Percent className="w-5 h-5 text-primary" />
        <h2 className="font-title-lg text-title-lg text-on-surface">Payment splits &amp; payout fees</h2>
        <Badge variant="warning">Super Admin Only</Badge>
      </div>
      <p className="font-body-md text-body-md text-on-surface-variant mb-6">
        Applies to campaigns paid and payouts requested from now on. Anything already paid keeps the terms it was paid
        under. To give one campaign a different split, set it on the Campaigns page before it is paid.
      </p>

      <h3 className="font-label-lg text-label-lg text-on-surface uppercase tracking-wider mb-3">Campaign payment split</h3>
      <div className="grid sm:grid-cols-2 gap-4 mb-2">
        <Input label="Platform share (%)" type="number" step="0.1" min="0" max="90" {...field('platformPct')} />
        <div className="flex flex-col justify-end pb-2">
          <p className="font-body-sm text-body-sm text-on-surface-variant">Creator receives</p>
          <p className="font-headline-md text-headline-md text-on-surface">
            {valid ? `${Math.round((100 - Number(form.platformPct)) * 1000) / 1000}%` : '–'}
          </p>
        </div>
      </div>
      <p className="font-body-sm text-body-sm text-on-surface-variant mb-6">
        On a {formatCurrency(exampleCampaign)} campaign: AirHouse keeps {formatCurrency(platformTake)}, the creator is paid{' '}
        {formatCurrency(exampleCampaign - platformTake)}.
      </p>

      <h3 className="font-label-lg text-label-lg text-on-surface uppercase tracking-wider mb-3">Creator payouts</h3>
      <div className="grid sm:grid-cols-3 gap-4 mb-2">
        <Input label="Payout fee (%)" type="number" step="0.1" min="0" max="50" {...field('payoutPct')} />
        <Input label="Flat fee per payout (R)" type="number" step="1" min="0" {...field('payoutFlat')} />
        <Input label="Minimum payout (R)" type="number" step="1" min="1" {...field('minPayout')} />
      </div>
      <p className="font-body-sm text-body-sm text-on-surface-variant mb-6">
        On a {formatCurrency(examplePayout)} payout: fee {formatCurrency(payoutFee)}, creator receives{' '}
        {formatCurrency(examplePayout - payoutFee)}.
      </p>

      <div className="flex items-center gap-3">
        <Button variant="primary" isLoading={saving} disabled={!valid || changed.length === 0} onClick={save}>
          Save fees
        </Button>
        {changed.length > 0 && valid && (
          <span className="font-body-sm text-body-sm text-on-surface-variant">
            {changed.length} unsaved change{changed.length > 1 ? 's' : ''}
          </span>
        )}
      </div>
    </div>
  )
}

export default FeesCard
