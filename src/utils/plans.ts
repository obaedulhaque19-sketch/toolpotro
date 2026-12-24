import type { Language, PlanHighlightTag, SubscriptionPlan } from '../types';

export const PLAN_TIER_PRESETS = [
  'Basic',
  'Standard',
  'Silver',
  'Gold',
  'Platinum',
  'Diamond',
  'Premium',
  'Pro',
  'Ultimate',
  'Enterprise',
  'Lifetime',
] as const;

export interface PlanHighlightOption {
  value: PlanHighlightTag;
  labels: Record<Language, string>;
  ribbonClass: string;
  borderClass: string;
}

export const PLAN_HIGHLIGHT_OPTIONS: PlanHighlightOption[] = [
  {
    value: 'best_selling',
    labels: {
      en: 'Best Selling',
      bn: 'বেস্ট সেলিং',
      hi: 'बेस्ट सेलिंग',
    },
    ribbonClass:
      'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-sm shadow-amber-900/25',
    borderClass: 'border-amber-500/70 dark:border-amber-400/70',
  },
  {
    value: 'most_popular',
    labels: {
      en: 'Most Popular',
      bn: 'সবচেয়ে জনপ্রিয়',
      hi: 'सबसे लोकप्रिय',
    },
    ribbonClass:
      'bg-gradient-to-r from-[#0d9488] to-emerald-500 text-white shadow-sm shadow-teal-950/25',
    borderClass: 'border-[#0d9488] dark:border-[#10d9a0]',
  },
  {
    value: 'best_value',
    labels: {
      en: 'Best Value',
      bn: 'সেরা ভ্যালু',
      hi: 'बेस्ट वैल्यू',
    },
    ribbonClass:
      'bg-gradient-to-r from-emerald-600 to-teal-500 text-white shadow-sm shadow-emerald-950/25',
    borderClass: 'border-emerald-500/75 dark:border-emerald-400/75',
  },
  {
    value: 'recommended',
    labels: {
      en: 'Recommended',
      bn: 'সুপারিশকৃত',
      hi: 'अनुशंसित',
    },
    ribbonClass:
      'bg-gradient-to-r from-sky-600 to-cyan-500 text-white shadow-sm shadow-sky-950/25',
    borderClass: 'border-sky-500/70 dark:border-sky-400/70',
  },
  {
    value: 'hot_deal',
    labels: {
      en: 'Hot Deal',
      bn: 'হট ডিল',
      hi: 'हॉट डील',
    },
    ribbonClass:
      'bg-gradient-to-r from-rose-600 to-orange-500 text-white shadow-sm shadow-rose-950/25',
    borderClass: 'border-rose-500/70 dark:border-rose-400/70',
  },
];

const HIGHLIGHT_MAP = new Map<PlanHighlightTag, PlanHighlightOption>(
  PLAN_HIGHLIGHT_OPTIONS.map((opt) => [opt.value, opt])
);

const DEFAULT_PLAN_SEQUENCE = [
  'Basic',
  'Standard',
  'Premium',
  'Pro',
  'Platinum',
  'Diamond',
  'Ultimate',
  'Enterprise',
];

export function isValidPlanHighlightTag(raw?: unknown): raw is PlanHighlightTag {
  return (
    raw === 'best_selling' ||
    raw === 'most_popular' ||
    raw === 'best_value' ||
    raw === 'recommended' ||
    raw === 'hot_deal'
  );
}

export function getPlanHighlightMeta(tag?: PlanHighlightTag | string | null): PlanHighlightOption | null {
  if (!tag || !isValidPlanHighlightTag(tag)) return null;
  return HIGHLIGHT_MAP.get(tag) || null;
}

export function getDefaultPlanName(existingCount: number): string {
  return DEFAULT_PLAN_SEQUENCE[existingCount % DEFAULT_PLAN_SEQUENCE.length] || 'Standard';
}

export function hasCompareAtPrice(plan?: Pick<SubscriptionPlan, 'price' | 'compareAtPrice'> | null): boolean {
  if (!plan) return false;
  return (
    typeof plan.compareAtPrice === 'number' &&
    Number.isFinite(plan.compareAtPrice) &&
    plan.compareAtPrice > plan.price &&
    plan.compareAtPrice > 0
  );
}

/**
 * Automatically computes the rounded percentage savings when Old Price > Current Price.
 */
export function getPlanDiscountPercent(
  plan?: Pick<SubscriptionPlan, 'price' | 'compareAtPrice'> | null
): number {
  if (!hasCompareAtPrice(plan) || !plan || typeof plan.compareAtPrice !== 'number') return 0;
  const pct = Math.round(((plan.compareAtPrice - plan.price) / plan.compareAtPrice) * 100);
  return pct > 0 && pct <= 100 ? pct : 0;
}

/**
 * Returns the explicit custom badge text if provided, otherwise automatically
 * computes a localized discount badge (e.g. "SAVE 70%" / "70% ছাড়") from Old Price vs Price.
 */
export function getPlanBadgeText(
  plan: Pick<SubscriptionPlan, 'price' | 'compareAtPrice' | 'badge'>,
  language: Language
): { text: string; isAutoDiscount: boolean } | null {
  const custom = (plan.badge || '').trim();
  if (custom) return { text: custom, isAutoDiscount: false };

  const pct = getPlanDiscountPercent(plan);
  if (pct <= 0) return null;

  const text =
    language === 'bn' ? `${pct}% ছাড়` : language === 'hi' ? `${pct}% छूट` : `SAVE ${pct}%`;
  return { text, isAutoDiscount: true };
}

/**
 * Returns the primary display price for cards/lists: prefers the first plan (Basic),
 * falling back to the first positive plan price, or the software's base price.
 */
export function getPrimaryPlanPrice(
  item: { price: number; plans?: Pick<SubscriptionPlan, 'price'>[] }
): number {
  const plans = item.plans || [];
  if (plans.length > 0) {
    const firstPrice = Number(plans[0].price);
    if (Number.isFinite(firstPrice) && firstPrice > 0) return firstPrice;
    const firstPositive = plans.map((p) => Number(p.price)).find((p) => Number.isFinite(p) && p > 0);
    if (firstPositive !== undefined) return firstPositive;
  }
  return Number(item.price) || 0;
}

