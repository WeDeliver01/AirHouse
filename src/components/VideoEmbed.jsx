import { useEffect, useState } from 'react'
import { ExternalLink, PlayCircle } from 'lucide-react'
import { VIDEO_PLATFORM_LABELS, describeVideo, resolveVideoUrl } from '../lib/video'

const TITLES = {
  youtube: 'YouTube video player',
  tiktok: 'TikTok video player',
  instagram: 'Instagram video player',
}

/**
 * Plays a YouTube, TikTok or Instagram video from its public link, in that
 * platform's own player.
 *
 * A TikTok share link (vt.tiktok.com/...) is first turned into the full
 * video link by our server. Until then, and if that fails, the visitor gets a
 * card linking to the video rather than an empty space.
 */
export function VideoEmbed({ url, className = '' }) {
  const [resolved, setResolved] = useState({ from: null, to: null, failed: false })
  const initial = describeVideo(url)
  const needsResolve = Boolean(initial.needsResolve)

  useEffect(() => {
    if (!needsResolve) return undefined
    let cancelled = false
    resolveVideoUrl(url).then((full) => {
      if (!cancelled) setResolved({ from: url, to: full, failed: !full })
    })
    return () => { cancelled = true }
  }, [url, needsResolve])

  if (!initial.platform) return null

  const current = needsResolve && resolved.from === url && resolved.to
    ? describeVideo(resolved.to)
    : initial
  const label = VIDEO_PLATFORM_LABELS[initial.platform]
  const portrait = current.orientation === 'portrait'
  const frameShape = portrait
    ? 'aspect-[9/16] max-w-[340px] mx-auto'
    : 'aspect-video'

  if (!current.embedUrl) {
    const pending = needsResolve && !(resolved.from === url && resolved.failed)
    return (
      <div className={`w-full ${portrait ? 'max-w-[340px] mx-auto' : ''} ${className}`}>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4 hover:bg-gray-100 transition-colors"
          aria-busy={pending || undefined}
        >
          <PlayCircle className={`w-8 h-8 text-primary shrink-0 ${pending ? 'animate-pulse' : ''}`} />
          <span className="flex-1 min-w-0">
            <span className="block font-medium text-gray-900">
              {pending ? `Loading ${label} video…` : `Watch on ${label}`}
            </span>
            <span className="block text-xs text-gray-500 truncate">{url}</span>
          </span>
          <ExternalLink className="w-4 h-4 text-gray-400 shrink-0" />
        </a>
      </div>
    )
  }

  return (
    <div className={`relative w-full overflow-hidden rounded-xl bg-black ${frameShape} ${className}`}>
      <iframe
        src={current.embedUrl}
        title={TITLES[current.platform]}
        className="absolute inset-0 w-full h-full border-0"
        allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture; web-share"
        allowFullScreen
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  )
}

export default VideoEmbed
