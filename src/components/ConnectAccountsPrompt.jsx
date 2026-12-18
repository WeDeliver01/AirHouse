import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { listMyAccounts } from '../lib/socialAccounts'

/** Nudge on the creator dashboard until at least one account is connected. */
const ConnectAccountsPrompt = () => {
  const [show, setShow] = useState(false)

  useEffect(() => {
    let alive = true
    listMyAccounts()
      .then((rows) => { if (alive) setShow(rows.length === 0) })
      .catch(() => {})
    return () => { alive = false }
  }, [])

  if (!show) return null

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl border border-outline-variant bg-surface-container-low">
      <div className="flex items-start gap-3">
        <span className="material-symbols-outlined text-secondary mt-0.5">verified</span>
        <div>
          <p className="font-label-lg text-label-lg text-on-surface">Verify your audience</p>
          <p className="font-body-sm text-body-sm text-on-surface-variant">
            Connect Instagram, TikTok or YouTube so hosts and developers see your real followers and engagement.
          </p>
        </div>
      </div>
      <Link
        to="/creator/settings#connected-accounts"
        className="shrink-0 inline-flex items-center justify-center px-5 h-10 rounded-full bg-primary text-white text-sm font-medium hover:opacity-90"
      >
        Connect accounts
      </Link>
    </div>
  )
}

export default ConnectAccountsPrompt
