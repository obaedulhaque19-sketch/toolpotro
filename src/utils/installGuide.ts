export const INSTALL_GUIDE_STEP_SEPARATOR = '\n\n---\n\n';
const STEP_SEPARATOR_REGEX = /\r?\n[ \t]*---[ \t]*\r?\n/;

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
