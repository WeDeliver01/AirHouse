import { Video } from 'lucide-react'
import { Card } from './ui'
import { VideoEmbed } from './VideoEmbed'
import { isValidVideoUrl } from '../lib/video'

/** A listing's videos, playable on the page. Renders nothing if it has none. */
export function ListingVideos({ urls, title = 'Videos' }) {
  const videos = (Array.isArray(urls) ? urls : []).filter(isValidVideoUrl)
  if (videos.length === 0) return null

  return (
    <Card>
      <h3 className="font-semibold mb-3 flex items-center gap-2">
        <Video className="w-5 h-5 text-primary" />
        {videos.length === 1 ? title.replace(/s$/, '') : title}
      </h3>
      <div className="space-y-4">
        {videos.map((url, i) => (
          <VideoEmbed key={`${url}-${i}`} url={url} />
        ))}
      </div>
    </Card>
  )
}

export default ListingVideos
