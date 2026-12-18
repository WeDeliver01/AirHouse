import { useCallback, useEffect, useState } from 'react'
import { UserPlus } from 'lucide-react'
import { getFeeSettings, setPlatformSetting } from '../../lib/platformSettings'
import { Button, Badge } from '../../components/ui'
import { toast } from 'react-hot-toast'

/**
 * Open or close public creator registration. When closed, the Register
 * page and the home page stop offering the creator role; existing creators
 * are unaffected.
 */
const CreatorSignupCard = () => {
  const [open, setOpen] = useState(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setOpen((await getFeeSettings({ fresh: true })).allowCreatorSignups)
  }, [])

  useEffect(() => { load() }, [load])

  const toggle = async () => {
    const next = !open
    setSaving(true)
    try {
      await setPlatformSetting('allow_creator_signups', next)
      setOpen(next)
      toast.success(next ? 'Creator signups are open' : 'Creator signups are closed')
    } catch (err) {
      toast.error(err.message || 'Could not change this setting')
    } finally {
      setSaving(false)
    }
  }

  if (open === null) return null

  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-md">
      <div className="flex items-center gap-2 mb-4">
        <UserPlus className="w-5 h-5 text-primary" />
        <h2 className="font-title-lg text-title-lg text-on-surface">Creator signups</h2>
        <Badge variant={open ? 'success' : 'secondary'}>{open ? 'Open' : 'Closed'}</Badge>
      </div>
      <p className="font-body-md text-body-md text-on-surface-variant mb-4">
        {open
          ? 'Anyone can register as a creator from the sign-up page. New creators are asked to connect their Instagram, TikTok or YouTube accounts so their numbers are verified.'
          : 'The sign-up page only offers the host / developer account. Existing creators can still sign in.'}
      </p>
      <Button variant="secondary" isLoading={saving} onClick={toggle}>
        {open ? 'Close creator signups' : 'Open creator signups'}
      </Button>
    </div>
  )
}

export default CreatorSignupCard
