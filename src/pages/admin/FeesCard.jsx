import { useCallback, useEffect, useMemo, useState } from 'react'
import { Percent } from 'lucide-react'
import { Button, Badge, Input } from '../../components/ui'
import { toast } from 'react-hot-toast'
import { getFeeSettings, setPlatformSetting } from '../../lib/platformSettings'
import { developerPriceCents } from '../../lib/pricing'
import { formatCurrency } from '../../lib/utils'

/** "2.7" (percent, as typed) <-> 0.027 (rate, as stored). */
const toPct = (rate) => String(Math.round(Number(rate) * 100000) / 1000)
const toRate = (pct) => Math.round(Number(pct) * 1000) / 100000

/**
 * The money terms a super admin controls:
 *
 *   - the platform share of every campaign payment (platform_fee_rate),
 *     added on top of the creator's rate-card price; a campaign can
 *     override it on the Campaigns page
 *   - the smallest payout a creator may request (payouts carry no fee)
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
      minPayout: String(s.minPayoutAmount),
    })
  }, [])

  useEffect(() => { load() }, [load])

  const errors = useMemo(() => {
    if (!form) return {}
    const e = {}
    const n = (v) => (v === '' ? NaN : Number(v))
    if (!(n(form.platformPct) >= 0 && n(form.platformPct) <= 90)) e.platformPct = 'Between 0 and 90'
    if (!(n(form.minPayout) >= 1 && n(form.minPayout) <= 100000)) e.minPayout = 'Between R1 and R100 000'
    return e
  }, [form])

  if (!form || !saved) return null

  const next = {
    platformFeeRate: toRate(form.platformPct),
    minPayoutAmount: Number(form.minPayout),
  }
  const changed = [
    ['platform_fee_rate', next.platformFeeRate, saved.platformFeeRate],
    ['min_payout_amount', next.minPayoutAmount, saved.minPayoutAmount],
  ].filter(([, a, b]) => Number(a) !== Number(b))

  const hasErrors = Object.keys(errors).length > 0
  const valid = !hasErrors

  // Worked example so the admin sees what a change means in rand: the
  // creator's price is what they receive, the share is added on top.
  const examplePrice = 10000
  const developerPays = valid ? developerPriceCents(examplePrice * 100, next.platformFeeRate) / 100 : examplePrice
  const platformTake = developerPays - examplePrice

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
        <h2 className="font-title-lg text-title-lg text-on-surface">Payment split &amp; payouts</h2>
        <Badge variant="warning">Super Admin Only</Badge>
      </div>
      <p className="font-body-md text-body-md text-on-surface-variant mb-6">
        Applies to campaigns booked and payouts requested from now on. Anything already paid keeps the terms it was paid
        under. To give one campaign a different split, set it on the Campaigns page before it is paid. Creator payouts
        carry no fee.
      </p>

      <h3 className="font-label-lg text-label-lg text-on-surface uppercase tracking-wider mb-3">Platform share &amp; payouts</h3>
      <div className="grid sm:grid-cols-2 gap-4 mb-2">
        <Input label="Platform share (%)" type="number" step="0.1" min="0" max="90" {...field('platformPct')} />
        <Input label="Minimum payout (R)" type="number" step="1" min="1" {...field('minPayout')} />
      </div>
      <p className="font-body-sm text-body-sm text-on-surface-variant mb-6">
        A creator priced at {formatCurrency(examplePrice)} is paid {formatCurrency(examplePrice)}. The developer pays{' '}
        {formatCurrency(developerPays)} and AirHouse keeps {formatCurrency(platformTake)}.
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
