import { useState } from 'react';
import { Play } from 'lucide-react';
import { toSafeYouTubeEmbedUrl } from '../utils/youtube';
import { SmartImage } from './SmartImage';

interface LiteYouTubeEmbedProps {
  videoId: string;
  embedUrl: string;
  title: string;
}

/**
 * Lightweight click-to-play YouTube embed facade.
 * Renders only a lazy-loaded thumbnail and play button on initial page load;
 * mounts the actual YouTube iframe only when the user clicks play.
 */
export function LiteYouTubeEmbed({ videoId, embedUrl, title }: LiteYouTubeEmbedProps) {
  const [activated, setActivated] = useState(false);
  const [thumbFallback, setThumbFallback] = useState(false);

  const safeBase = toSafeYouTubeEmbedUrl(videoId) || embedUrl;
  const autoplaySrc = safeBase.includes('?') ? `${safeBase}&autoplay=1` : `${safeBase}?autoplay=1`;
  const thumbUrl = thumbFallback
    ? `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`
    : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  if (activated) {
    return (
      <div className="aspect-video w-full rounded-xl overflow-hidden border border-teal-900/15 dark:border-teal-500/20 bg-black">
        <iframe
          src={autoplaySrc}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
          className="w-full h-full border-0"
        />
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setActivated(true)}
      aria-label={`Play video: ${title}`}
      className="group relative aspect-video w-full rounded-xl overflow-hidden border border-teal-900/15 dark:border-teal-500/20 bg-black cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
    >
      <SmartImage
        src={thumbUrl}
        alt={title}
        decoding="async"
        onError={() => setThumbFallback(true)}
        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
      />
      <span
        aria-hidden="true"
        className="absolute inset-0 bg-black/25 group-hover:bg-black/35 transition-colors flex items-center justify-center"
      >
        <span className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#0d9488] group-hover:bg-[#0f766e] dark:bg-[#10d9a0] dark:group-hover:bg-[#0ec28f] text-white dark:text-slate-950 shadow-lg flex items-center justify-center transition-transform duration-200 group-hover:scale-105">
          <Play className="w-6 h-6 sm:w-7 sm:h-7 fill-current ml-0.5" />
        </span>
      </span>
    </button>
  );
}
