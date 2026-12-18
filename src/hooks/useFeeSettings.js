import { useEffect, useState } from 'react'
import { DEFAULT_FEE_SETTINGS, getFeeSettings } from '../lib/platformSettings'

/** The admin-set fee terms and signup switch. Starts with the defaults. */
export default function useFeeSettings() {
  const [settings, setSettings] = useState(DEFAULT_FEE_SETTINGS)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    getFeeSettings().then((s) => {
      if (!alive) return
      setSettings(s)
      setLoading(false)
    })
    return () => { alive = false }
  }, [])

  return { ...settings, loading }
}
