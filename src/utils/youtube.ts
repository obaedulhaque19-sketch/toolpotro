const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Extracts a validated 11-character YouTube video ID from either:
 * - A pasted YouTube <iframe> embed HTML snippet
 * - A standard youtube.com/watch?v=... URL
 * - A shortened youtu.be/... URL
 * - A youtube.com/shorts/..., /live/..., or /embed/... URL
 * - A raw 11-character YouTube video ID
 *
 * Returns null if no valid YouTube video ID can be parsed.
 * Never returns arbitrary URLs or raw HTML (prevents XSS / open iframe injection).
 */
export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;

  // If raw 11-char ID
  if (YOUTUBE_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  // Extract src="..." or src='...' if user pasted an <iframe> snippet
  let candidate = trimmed;
  const iframeSrcMatch = trimmed.match(/src\s*=\s*["']([^"']+)["']/i);
  if (iframeSrcMatch?.[1]) {
    candidate = iframeSrcMatch[1].trim();
  }

  // Try parsing as URL (handle protocol-relative URLs like //www.youtube.com/...)
  const normalizedUrl = candidate.startsWith('//') ? `https:${candidate}` : candidate;

  try {
    const parsed = new URL(normalizedUrl);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');

    if (host === 'youtu.be') {
      const seg = parsed.pathname.split('/').filter(Boolean)[0] || '';
      return YOUTUBE_ID_REGEX.test(seg) ? seg : null;
    }

    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const vParam = parsed.searchParams.get('v');
      if (vParam && YOUTUBE_ID_REGEX.test(vParam)) {
        return vParam;
      }

      const segments = parsed.pathname.split('/').filter(Boolean);
      if (
        segments.length >= 2 &&
        ['embed', 'shorts', 'live', 'v'].includes(segments[0]) &&
        YOUTUBE_ID_REGEX.test(segments[1])
      ) {
        return segments[1];
      }
    }
  } catch {
    // Fallback regex scan for partial embed URLs
    const fallbackMatch = candidate.match(
      /(?:youtube(?:-nocookie)?\.com\/(?:embed\/|shorts\/|live\/|watch\?[^"'\s]*v=)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
    );
    if (fallbackMatch?.[1] && YOUTUBE_ID_REGEX.test(fallbackMatch[1])) {
      return fallbackMatch[1];
    }
  }

  return null;
}

/**
 * Returns a strictly sanitized YouTube embed URL (`https://www.youtube.com/embed/{id}?rel=0`)
 * or null if invalid. Safe to pass directly into React `<iframe src={...} />`.
 */
export function toSafeYouTubeEmbedUrl(input: string): string | null {
  const videoId = extractYouTubeVideoId(input);
  if (!videoId) return null;
  return `https://www.youtube.com/embed/${videoId}?rel=0`;
}
