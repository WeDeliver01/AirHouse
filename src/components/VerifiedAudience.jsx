import { useEffect, useState } from 'react'
import { compactNumber, formatEngagement, getVerifiedStats, platformLabel } from '../lib/socialAccounts'

/**
 * A creator's connected accounts as developers see them: numbers read
 * directly from Instagram, TikTok or YouTube, not typed in by the creator.
 * Renders nothing when the creator has connected none (or the viewer is
 * signed out, since the view is for signed-in users only).
 */
const VerifiedAudience = ({ creatorId }) => {
  const [rows, setRows] = useState([])

  useEffect(() => {
    let alive = true
    if (creatorId) getVerifiedStats(creatorId).then((r) => { if (alive) setRows(r) })
    return () => { alive = false }
  }, [creatorId])

  if (!rows.length) return null

  return (
    <section className="flex flex-col gap-md">
      <h2 className="font-headline-lg text-headline-lg text-on-surface pb-sm border-b border-outline-variant flex items-center gap-2">
        Verified audience
        <span className="material-symbols-outlined icon-fill text-secondary text-[22px]" aria-hidden="true">verified</span>
      </h2>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-md">
        {rows.map((r) => (
          <div key={r.platform} className="rounded-xl border border-outline-variant bg-surface-container-lowest p-md">
            <div className="flex items-center justify-between mb-3">
              <p className="font-label-lg text-label-lg text-on-surface">{platformLabel(r.platform)}</p>
              {r.username && (
                <a href={r.profile_url || '#'} target="_blank" rel="noopener noreferrer" className="text-secondary text-[13px] hover:underline truncate ml-2">
                  @{r.username}
                </a>
              )}
            </div>
            <dl className="grid grid-cols-3 gap-2">
              <div>
                <dt className="text-[11px] uppercase tracking-wider text-on-surface-variant">{r.platform === 'youtube' ? 'Subs' : 'Followers'}</dt>
                <dd className="font-data-mono text-on-surface">{compactNumber(r.followers_count)}</dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wider text-on-surface-variant">Avg. views</dt>
                <dd className="font-data-mono text-on-surface">{compactNumber(r.avg_views)}</dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wider text-on-surface-variant">Engagement</dt>
                <dd className="font-data-mono text-on-surface">{formatEngagement(r.engagement_rate)}</dd>
              </div>
            </dl>
          </div>
        ))}
      </div>
    </section>
  )
}

export default VerifiedAudience
