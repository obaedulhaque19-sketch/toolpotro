import {
  Aperture,
  Award,
  Boxes,
  Compass,
  Cpu,
  Diamond,
  Flame,
  Gem,
  Hexagon,
  Layers,
  Orbit,
  Shield,
  Sparkles,
  Star,
  Triangle,
  Zap,
} from 'lucide-react';

const SYMBOL_ICONS = [
  Diamond,
  Star,
  Hexagon,
  Shield,
  Sparkles,
  Compass,
  Triangle,
  Layers,
  Cpu,
  Flame,
  Award,
  Gem,
  Zap,
  Aperture,
  Orbit,
  Boxes,
] as const;

const AVATAR_PALETTES = [
  'bg-teal-600/15 text-teal-800 border-teal-600/25 dark:bg-teal-400/15 dark:text-teal-200 dark:border-teal-400/30',
  'bg-emerald-600/15 text-emerald-800 border-emerald-600/25 dark:bg-emerald-400/15 dark:text-emerald-200 dark:border-emerald-400/30',
  'bg-sky-600/15 text-sky-800 border-sky-600/25 dark:bg-sky-400/15 dark:text-sky-200 dark:border-sky-400/30',
  'bg-cyan-600/15 text-cyan-800 border-cyan-600/25 dark:bg-cyan-400/15 dark:text-cyan-200 dark:border-cyan-400/30',
  'bg-indigo-600/15 text-indigo-800 border-indigo-600/25 dark:bg-indigo-400/15 dark:text-indigo-200 dark:border-indigo-400/30',
  'bg-amber-600/15 text-amber-800 border-amber-600/25 dark:bg-amber-400/15 dark:text-amber-200 dark:border-amber-400/30',
  'bg-rose-600/15 text-rose-800 border-rose-600/25 dark:bg-rose-400/15 dark:text-rose-200 dark:border-rose-400/30',
  'bg-slate-600/15 text-slate-800 border-slate-600/25 dark:bg-slate-400/15 dark:text-slate-200 dark:border-slate-400/30',
] as const;

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Deterministic abstract geometric symbol avatar (no human or animal imagery).
 */
export function ReviewAvatar({
  seed,
  size = 'md',
}: {
  seed: string;
  size?: 'sm' | 'md';
}) {
  const hash = hashSeed(seed || 'toolpotro');
  const Icon = SYMBOL_ICONS[hash % SYMBOL_ICONS.length];
  const palette = AVATAR_PALETTES[(hash >>> 4) % AVATAR_PALETTES.length];
  const dims = size === 'sm' ? 'w-8 h-8 rounded-lg' : 'w-10 h-10 rounded-xl';
  const iconDims = size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';

  return (
    <div
      className={`${dims} ${palette} border flex items-center justify-center shrink-0`}
      aria-hidden="true"
    >
      <Icon className={iconDims} />
    </div>
  );
}
