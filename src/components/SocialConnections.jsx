import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'react-hot-toast'
import {
  CONNECT_ERRORS,
  SOCIAL_PLATFORMS,
  compactNumber,
  disconnectAccount,
  formatEngagement,
  listAvailablePlatforms,
  listMyAccounts,
  platformLabel,
  startConnect,
  syncAccount,
} from '../lib/socialAccounts'
import { formatDistanceToNow } from 'date-fns'

const Stat = ({ label, value }) => (
  <div>
    <p className="text-[11px] uppercase tracking-wider text-gray-500">{label}</p>
    <p className="text-[15px] font-semibold text-gray-900 tabular-nums">{value}</p>
  </div>
)

function syncedAgo(iso) {
  if (!iso) return 'Not synced yet'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'Not synced yet'
  return `Updated ${formatDistanceToNow(d, { addSuffix: true })}`
}

/**
 * Lets a creator link Instagram, TikTok and YouTube through each platform's
 * own sign-in, so AirHouse reads their audience and performance numbers
 * directly instead of trusting self-reported figures.
 */
const SocialConnections = ({ compact = false }) => {
  const [accounts, setAccounts] = useState([])
  const [available, setAvailable] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(null)
  const [searchParams, setSearchParams] = useSearchParams()

  const load = useCallback(async () => {
    try {
      const [rows, platforms] = await Promise.all([listMyAccounts(), listAvailablePlatforms()])
      setAccounts(rows)
      setAvailable(platforms)
    } catch (e) {
      toast.error(e.message || 'Could not load your connected accounts')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  // Coming back from a platform's consent screen.
  useEffect(() => {
    const platform = searchParams.get('social')
    const result = searchParams.get('result')
    if (!platform || !result) return
    if (result === 'connected') {
      toast.success(`${platformLabel(platform)} connected`)
    } else {
      const reason = searchParams.get('reason')
      toast.error(CONNECT_ERRORS[reason] || `Could not connect ${platformLabel(platform)}. Please try again.`)
    }
    const next = new URLSearchParams(searchParams)
    ;['social', 'result', 'reason'].forEach((k) => next.delete(k))
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams])

  const onConnect = async (platform) => {
    setBusy(platform)
    try {
      await startConnect(platform)
    } catch (e) {
      toast.error(e.message || 'Could not start the connection')
      setBusy(null)
    }
  }

  const onSync = async (account) => {
    setBusy(account.id)
    try {
      const updated = await syncAccount(account.id)
      setAccounts((prev) => prev.map((a) => (a.id === account.id ? { ...a, ...updated } : a)))
      toast.success('Numbers refreshed')
    } catch (e) {
      toast.error(e.message || 'Could not refresh')
      load()
    } finally {
      setBusy(null)
    }
  }

  const onDisconnect = async (account) => {
    if (!window.confirm(`Disconnect ${platformLabel(account.platform)}? Developers will no longer see its verified numbers.`)) return
    setBusy(account.id)
    try {
      await disconnectAccount(account.id)
      setAccounts((prev) => prev.filter((a) => a.id !== account.id))
      toast.success('Disconnected')
    } catch (e) {
      toast.error(e.message || 'Could not disconnect')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div id="connected-accounts" className="bg-white rounded-2xl p-6 border border-gray-100 scroll-mt-24">
      <div className="flex items-center gap-3 mb-2">
        <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center">
          <span className="material-symbols-outlined text-primary text-[20px]">link</span>
        </div>
        <div>
          <h2 className="font-semibold text-gray-900">Connected accounts</h2>
          <p className="text-sm text-gray-500">
            Link your profiles so developers see verified followers and engagement, read straight from each platform.
          </p>
        </div>
      </div>
      {!compact && (
        <p className="text-xs text-gray-500 mb-6 ml-[52px]">
          AirHouse only asks for read access. We can never post, message, or change anything on your accounts,
          and you can disconnect at any time.
        </p>
      )}

      <div className="space-y-3 mt-4">
        {SOCIAL_PLATFORMS.map((platform) => {
          const account = accounts.find((a) => a.platform === platform.id)
          const canConnect = available.includes(platform.id)

          if (!account) {
            return (
              <div key={platform.id} className="flex items-center justify-between gap-3 p-4 rounded-xl border border-gray-100 bg-gray-50">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="material-symbols-outlined text-gray-500">{platform.icon}</span>
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900 text-sm">{platform.label}</p>
                    <p className="text-xs text-gray-500">{platform.note}</p>
                  </div>
                </div>
                {loading ? (
                  <span className="text-xs text-gray-400">Loading…</span>
                ) : canConnect ? (
                  <button
                    type="button"
                    onClick={() => onConnect(platform.id)}
                    disabled={busy === platform.id}
                    className="shrink-0 inline-flex items-center gap-1.5 px-4 h-9 rounded-full bg-primary text-white text-sm font-medium hover:opacity-90 disabled:opacity-50"
                  >
                    {busy === platform.id ? 'Opening…' : 'Connect'}
                  </button>
                ) : (
                  <span className="shrink-0 text-xs text-gray-500">Coming soon</span>
                )}
              </div>
            )
          }

          const needsReauth = account.status !== 'active'
          return (
            <div key={platform.id} className={`p-4 rounded-xl border ${needsReauth ? 'border-amber-300 bg-amber-50' : 'border-gray-100 bg-gray-50'}`}>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {account.avatar_url ? (
                    <img src={account.avatar_url} alt="" className="w-9 h-9 rounded-full object-cover" referrerPolicy="no-referrer" />
                  ) : (
                    <span className="material-symbols-outlined text-gray-500">{platform.icon}</span>
                  )}
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900 text-sm truncate">
                      {platform.label}
                      {account.username && (
                        <a
                          href={account.profile_url || '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ml-2 text-secondary hover:underline font-normal"
                        >
                          @{account.username}
                        </a>
                      )}
                    </p>
                    <p className="text-xs text-gray-500">
                      {needsReauth ? 'Needs reconnecting' : syncedAgo(account.last_synced_at)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {needsReauth ? (
                    canConnect && (
                      <button
                        type="button"
                        onClick={() => onConnect(platform.id)}
                        disabled={busy === platform.id}
                        className="px-4 h-9 rounded-full bg-primary text-white text-sm font-medium hover:opacity-90 disabled:opacity-50"
                      >
                        Reconnect
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSync(account)}
                      disabled={busy === account.id}
                      className="text-xs text-secondary hover:underline disabled:opacity-50"
                    >
                      {busy === account.id ? 'Refreshing…' : 'Refresh'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDisconnect(account)}
                    disabled={busy === account.id}
                    className="text-xs text-gray-500 hover:text-error disabled:opacity-50"
                  >
                    Disconnect
                  </button>
                </div>
              </div>

              {needsReauth && account.last_error && (
                <p className="mt-2 text-xs text-amber-800">{account.last_error}</p>
              )}

              {!needsReauth && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
                  <Stat label={platform.id === 'youtube' ? 'Subscribers' : 'Followers'} value={compactNumber(account.followers_count)} />
                  <Stat label="Avg. views" value={compactNumber(account.avg_views)} />
                  <Stat label="Avg. likes" value={compactNumber(account.avg_likes)} />
                  <Stat label="Engagement" value={formatEngagement(account.engagement_rate)} />
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default SocialConnections
