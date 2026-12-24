import type { InstallGuideStepItem, InstallGuideStepMediaType, SoftwareItem } from '../types';

export const INSTALL_GUIDE_STEP_SEPARATOR = '\n\n---\n\n';
const STEP_SEPARATOR_REGEX = /\r?\n[ \t]*---[ \t]*\r?\n/;
export const MAX_INSTALL_GUIDE_STEPS = 25;

/**
 * Parses a stored `installGuide` string into discrete ordered steps.
 * - Multi-line guides saved with the `---` separator line preserve internal newlines within each step.
 * - Legacy single-line guides (no separator) split on each newline so existing apps remain unchanged.
 */
export function parseInstallGuideSteps(raw?: string | null): string[] {
  const text = (raw || '').trim();
  if (!text) return [];

  if (STEP_SEPARATOR_REGEX.test(text)) {
    return text
      .split(STEP_SEPARATOR_REGEX)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }

  return text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/**
 * Serializes discrete editor steps back into the existing `installGuide` string field.
 * Uses plain `\n` when no step has internal line breaks for clean backward compatibility,
 * and `\n\n---\n\n` whenever any step contains multiple lines.
 */
export function serializeInstallGuideSteps(steps: string[]): string {
  const clean = steps.map((s) => s.trim()).filter((s) => s.length > 0);
  if (clean.length === 0) return '';
  if (clean.length === 1) return clean[0].slice(0, 4000);

  const hasMultiLineStep = clean.some((s) => /\r?\n/.test(s));
  const joined = hasMultiLineStep
    ? clean.join(INSTALL_GUIDE_STEP_SEPARATOR)
    : clean.join('\n');
  return joined.slice(0, 4000);
}

/**
 * Validates that an install guide step image URL is an explicit http(s) URL.
 */
export function isSafeInstallGuideImageUrl(raw?: string | null): boolean {
  const trimmed = (raw || '').trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function createInstallGuideStepId(index = 0): string {
  return `step_${Date.now()}_${index + 1}_${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Reads structured `installGuideSteps` if present, otherwise converts legacy `installGuide`
 * plain text into text-only step items so existing software pages work unchanged.
 */
export function parseInstallGuideStepItems(
  item?: Pick<SoftwareItem, 'installGuide' | 'installGuideSteps'> | null
): InstallGuideStepItem[] {
  if (!item) return [];

  if (Array.isArray(item.installGuideSteps) && item.installGuideSteps.length > 0) {
    return item.installGuideSteps
      .slice(0, MAX_INSTALL_GUIDE_STEPS)
      .map((step, idx) => {
        const mediaType: InstallGuideStepMediaType =
          step?.mediaType === 'image' || step?.mediaType === 'video' ? step.mediaType : 'none';
        const imageUrl = (step?.imageUrl || '').trim();
        const videoEmbed = (step?.videoEmbed || '').trim();
        const normalized: InstallGuideStepItem = {
          id: (step?.id || `step_${idx + 1}`).trim().slice(0, 80) || `step_${idx + 1}`,
          text: typeof step?.text === 'string' ? step.text : '',
          mediaType,
        };
        if (mediaType === 'image' && imageUrl) normalized.imageUrl = imageUrl;
        if (mediaType === 'video' && videoEmbed) normalized.videoEmbed = videoEmbed;
        return normalized;
      })
      .filter((s) => s.text.trim().length > 0 || Boolean(s.imageUrl) || Boolean(s.videoEmbed));
  }

  return parseInstallGuideSteps(item.installGuide)
    .slice(0, MAX_INSTALL_GUIDE_STEPS)
    .map((text, idx) => ({
      id: `step_legacy_${idx + 1}`,
      text,
      mediaType: 'none' as const,
    }));
}

/**
 * Cleans editor draft items before saving to Firestore:
 * - Drops steps that have neither text nor valid media
 * - Enforces field length limits matching `firestore.rules`
 * - Strips empty or inactive media fields so documents stay compact
 */
export function sanitizeInstallGuideStepItems(steps: InstallGuideStepItem[]): InstallGuideStepItem[] {
  return steps
    .slice(0, MAX_INSTALL_GUIDE_STEPS)
    .map((step, idx) => {
      const text = (step.text || '').trim().slice(0, 2000);
      const rawType: InstallGuideStepMediaType =
        step.mediaType === 'image' || step.mediaType === 'video' ? step.mediaType : 'none';
      const imageUrl = rawType === 'image' ? (step.imageUrl || '').trim().slice(0, 1500) : '';
      const videoEmbed = rawType === 'video' ? (step.videoEmbed || '').trim().slice(0, 1500) : '';
      const hasValidMedia =
        (rawType === 'image' && isSafeInstallGuideImageUrl(imageUrl)) ||
        (rawType === 'video' && videoEmbed.length >= 5);
      const effectiveMediaType: InstallGuideStepMediaType = hasValidMedia ? rawType : 'none';

      const cleaned: InstallGuideStepItem = {
        id: (step.id || createInstallGuideStepId(idx)).trim().slice(0, 80),
        text,
        mediaType: effectiveMediaType,
      };
      if (effectiveMediaType === 'image') cleaned.imageUrl = imageUrl;
      if (effectiveMediaType === 'video') cleaned.videoEmbed = videoEmbed;
      return cleaned;
    })
    .filter((s) => s.text.length > 0 || s.mediaType === 'image' || s.mediaType === 'video');
}

