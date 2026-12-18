import { useState } from 'react'
import { toast } from 'react-hot-toast'
import { supabase } from '../../lib/supabase'
import { formatRate } from '../../lib/platformSettings'

/**
 * The platform share for one campaign, editable by a super admin until the
 * campaign is paid. Blank = use the platform default from Settings.
 */
const CampaignSplitControl = ({ campaign, defaultRate, canEdit, onSaved }) => {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState('')
  const [saving, setSaving] = useState(false)

  const override = campaign.platform_fee_rate
  const effective = override != null ? Number(override) : defaultRate
  const paid = Boolean(campaign.funded_at)

  const start = () => {
    setValue(override != null ? String(Math.round(Number(override) * 100000) / 1000) : '')
    setEditing(true)
  }

  const save = async () => {
    const trimmed = value.trim()
    const rate = trimmed === '' ? null : Math.round(Number(trimmed) * 1000) / 100000
    if (rate !== null && !(rate >= 0 && rate <= 0.9)) {
      toast.error('Enter a share between 0 and 90, or leave it blank for the default')
      return
    }
    setSaving(true)
    try {
      const { data, error } = await supabase.rpc('set_campaign_fee_rate', {
        p_campaign_id: campaign.id,
        p_rate: rate,
      })
      if (error) throw error
      toast.success(rate === null ? 'Using the default split' : `Platform share set to ${formatRate(rate)}`)
      setEditing(false)
      onSaved?.({
        platform_fee_rate: data?.platform_fee_rate ?? rate,
        platform_fee: data?.platform_fee,
        creator_budget: data?.creator_budget,
      })
    } catch (err) {
      toast.error(err.message?.replace(/^.*?:\s*/, '') || 'Could not change the split')
    } finally {
      setSaving(false)
    }
  }

  if (editing) {
    return (
      <div className="flex items-center justify-end gap-1">
        <input
          type="number"
          step="0.1"
          min="0"
          max="90"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={String(Math.round(defaultRate * 100000) / 1000)}
          aria-label="Platform share percent"
          className="w-16 h-8 px-2 rounded border border-outline-variant text-right font-data-mono"
        />
        <span className="text-on-surface-variant">%</span>
        <button type="button" onClick={save} disabled={saving} className="text-secondary hover:underline px-1 disabled:opacity-50">
          Save
        </button>
        <button type="button" onClick={() => setEditing(false)} className="text-on-surface-variant hover:underline px-1">
          Cancel
        </button>
      </div>
    )
  }

  return (
    <div className="flex items-center justify-end gap-2">
      <span className="font-data-mono text-data-mono text-on-surface">{formatRate(effective)}</span>
      {override == null && <span className="text-[11px] text-on-surface-variant">default</span>}
      {canEdit && !paid && (
        <button type="button" onClick={start} className="text-secondary hover:underline text-[12px]">
          Edit
        </button>
      )}
    </div>
  )
}

export default CampaignSplitControl
