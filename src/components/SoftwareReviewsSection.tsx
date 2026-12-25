import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  MessageSquare,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ReviewAvatar } from './ReviewAvatar';
import type {
  ReviewsSummaryResponse,
  SoftwareReviewPublic,
} from '../types';

interface SoftwareReviewsSectionProps {
  softwareId: string;
  softwareName: string;
  pricingMode: 'free' | 'paid_download' | 'freemium_license';
  prefillPasskey?: string;
  autoOpenForm?: boolean;
  openTrigger?: number;
  onStatsChange?: (stats: { ratingAvg: number; ratingCount: number }) => void;
}

const REVIEWS_COPY = {
  en: {
    title: 'Customer Reviews',
    subtitle: 'Verified ratings from real license holders & free download passkeys.',
    writeBtn: 'Write a Review',
    hideForm: 'Close Form',
    noReviews: 'No reviews yet. Be the first to share your experience!',
    loadMore: 'Load More Reviews',
    loading: 'Loading reviews...',
    verifiedBadge: 'Verified Buyer',
    freePassBadge: 'Free User',
    adminReplyLabel: 'Developer Reply',
    nameLabel: 'Your Name',
    namePlaceholder: 'e.g. Tanvir',
    emailLabel: 'Email (optional — shown masked)',
    emailPlaceholder: 'you@gmail.com',
    passkeyLabel: 'License Key or Free Review Passkey',
    passkeyHintFree: 'Download the free version above to receive a single-use review passkey.',
    passkeyHintPaid: 'Enter your active License Key (max 3 reviews per key).',
    passkeyPlaceholder: 'TP-XXXX-XXXX-XXXX or TP-REV-XXXX-XXXX',
    ratingLabel: 'Your Rating',
    commentLabel: 'Your Review',
    commentPlaceholder: 'Share what you liked or how this software helped you...',
    submitBtn: 'Submit Review',
    submitting: 'Submitting...',
    successMsg: 'Thank you! Your review has been published.',
    outOf: 'out of 5',
    reviewCountSuffix: 'reviews',
    quickPromptTitle: 'Used this app? Share your honest experience!',
    quickPromptPlaceholder: 'Write a comment or tap stars to leave a review...',
    quickPromptBtn: 'Add Review',
    mismatchTitle: 'This key belongs to a different app',
    mismatchBody: (current: string, target: string) =>
      `This key/passkey is not for "${current}". It belongs to "${target}".`,
    mismatchBtn: (target: string) => `Review on ${target}`,
  },
  bn: {
    title: 'ক্রেতাদের রিভিউ',
    subtitle: 'আসল লাইসেন্স কী ও ফ্রি ডাউনলোড পাসকি দিয়ে যাচাইকৃত রিভিউ।',
    writeBtn: 'রিভিউ লিখুন',
    hideForm: 'ফর্ম বন্ধ করুন',
    noReviews: 'এখনো কোনো রিভিউ নেই। প্রথম রিভিউটি আপনিই দিন!',
    loadMore: 'আরও রিভিউ দেখুন',
    loading: 'রিভিউ লোড হচ্ছে...',
    verifiedBadge: 'ভেরিফায়েড ক্রেতা',
    freePassBadge: 'ফ্রি ব্যবহারকারী',
    adminReplyLabel: 'অ্যাডমিনের উত্তর',
    nameLabel: 'আপনার নাম',
    namePlaceholder: 'যেমন: তানভীর',
    emailLabel: 'ইমেইল (ঐচ্ছিক — আংশিক ঢাকা থাকবে)',
    emailPlaceholder: 'you@gmail.com',
    passkeyLabel: 'লাইসেন্স কী অথবা ফ্রি রিভিউ পাসকি',
    passkeyHintFree: 'উপরে ফ্রি ভার্সন ডাউনলোড করলেই ১ বার ব্যবহারযোগ্য রিভিউ পাসকি পাবেন।',
    passkeyHintPaid: 'আপনার সক্রিয় লাইসেন্স কী দিন (একটি কী দিয়ে সর্বোচ্চ ৩টি রিভিউ)।',
    passkeyPlaceholder: 'TP-XXXX-XXXX-XXXX অথবা TP-REV-XXXX-XXXX',
    ratingLabel: 'আপনার রেটিং',
    commentLabel: 'আপনার মন্তব্য',
    commentPlaceholder: 'সফটওয়্যারটি ব্যবহারের অভিজ্ঞতা লিখুন...',
    submitBtn: 'রিভিউ সাবমিট করুন',
    submitting: 'সাবমিট হচ্ছে...',
    successMsg: 'ধন্যবাদ! আপনার রিভিউটি সফলভাবে প্রকাশিত হয়েছে।',
    outOf: '৫-এর মধ্যে',
    reviewCountSuffix: 'টি রিভিউ',
    quickPromptTitle: 'অ্যাপটি ব্যবহার করেছেন? আপনার অভিজ্ঞতা লিখুন!',
    quickPromptPlaceholder: 'মন্তব্য লিখুন অথবা স্টারে ক্লিক করে রিভিউ দিন...',
    quickPromptBtn: 'মন্তব্য লিখুন',
    mismatchTitle: 'এই কী-টি অন্য অ্যাপের',
    mismatchBody: (current: string, target: string) =>
      `এই কী বা পাসকি-টি "${current}"-এর নয়। এটি "${target}"-এর কী।`,
    mismatchBtn: (target: string) => `${target}-এ গিয়ে রিভিউ দিন`,
  },
  hi: {
    title: 'ग्राहक रिव्यू',
    subtitle: 'असली लाइसेंस की और फ्री डाउनलोड पासकी से सत्यापित रिव्यू।',
    writeBtn: 'रिव्यू लिखें',
    hideForm: 'फ़ॉर्म बंद करें',
    noReviews: 'अभी कोई रिव्यू नहीं है। पहला रिव्यू आप लिखें!',
    loadMore: 'और रिव्यू देखें',
    loading: 'रिव्यू लोड हो रहे हैं...',
    verifiedBadge: 'वेरिफाइड खरीदार',
    freePassBadge: 'फ्री यूज़र',
    adminReplyLabel: 'डेवलपर का जवाब',
    nameLabel: 'आपका नाम',
    namePlaceholder: 'जैसे: राहुल',
    emailLabel: 'ईमेल (वैकल्पिक — आंशिक छुपा रहेगा)',
    emailPlaceholder: 'you@gmail.com',
    passkeyLabel: 'लाइसेंस की या फ्री रिव्यू पासकी',
    passkeyHintFree: 'ऊपर फ्री वर्ज़न डाउनलोड करने पर सिंगल-यूज़ रिव्यू पासकी मिलेगी।',
    passkeyHintPaid: 'अपनी सक्रिय लाइसेंस की दर्ज करें (प्रति की अधिकतम 3 रिव्यू)।',
    passkeyPlaceholder: 'TP-XXXX-XXXX-XXXX या TP-REV-XXXX-XXXX',
    ratingLabel: 'आपकी रेटिंग',
    commentLabel: 'आपका रिव्यू',
    commentPlaceholder: 'अपना अनुभव साझा करें...',
    submitBtn: 'रिव्यू सबमिट करें',
    submitting: 'सबमिट हो रहा है...',
    successMsg: 'धन्यवाद! आपका रिव्यू प्रकाशित हो गया है।',
    outOf: '5 में से',
    reviewCountSuffix: 'रिव्यू',
    quickPromptTitle: 'इस ऐप का उपयोग किया? अपना अनुभव साझा करें!',
    quickPromptPlaceholder: 'कमेंट लिखें या स्टार चुनकर रिव्यू दें...',
    quickPromptBtn: 'कमेंट लिखें',
    mismatchTitle: 'यह की दूसरे ऐप की है',
    mismatchBody: (current: string, target: string) =>
      `यह की/पासकी "${current}" की नहीं है। यह "${target}" की है।`,
    mismatchBtn: (target: string) => `${target} पर जाकर रिव्यू दें`,
  },
} as const;

export function SoftwareReviewsSection({
  softwareId,
  softwareName,
  pricingMode,
  prefillPasskey,
  autoOpenForm,
  openTrigger,
  onStatsChange,
}: SoftwareReviewsSectionProps) {
  const { language } = useApp();
  const c = REVIEWS_COPY[language] || REVIEWS_COPY.en;

  const formRef = useRef<HTMLFormElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const successBannerRef = useRef<HTMLDivElement | null>(null);

  const [reviews, setReviews] = useState<SoftwareReviewPublic[]>([]);
  const [ratingAvg, setRatingAvg] = useState(0);
  const [ratingCount, setRatingCount] = useState(0);
  const [distribution, setDistribution] = useState<Record<string, number>>({
    '1': 0,
    '2': 0,
    '3': 0,
    '4': 0,
    '5': 0,
  });
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [showForm, setShowForm] = useState(Boolean(autoOpenForm));
  const [reviewerName, setReviewerName] = useState('');
  const [reviewerEmail, setReviewerEmail] = useState('');
  const [passkey, setPasskey] = useState(prefillPasskey || '');
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [suggestedSoftware, setSuggestedSoftware] = useState<{ id: string; name: string } | null>(
    null
  );
  const [submitSuccess, setSubmitSuccess] = useState(false);

  const openAndFocusForm = (presetRating?: number) => {
    if (typeof presetRating === 'number') {
      setRating(presetRating);
    }
    setSubmitError(null);
    setSuggestedSoftware(null);
    setSubmitSuccess(false);
    setShowForm(true);
    window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      nameInputRef.current?.focus({ preventScroll: true });
    }, 80);
  };

  useEffect(() => {
    if (prefillPasskey) {
      setPasskey(prefillPasskey);
    }
  }, [prefillPasskey]);

  useEffect(() => {
    if (autoOpenForm) {
      setShowForm(true);
    }
  }, [autoOpenForm, softwareId]);

  useEffect(() => {
    if (!openTrigger) return;
    if (prefillPasskey) {
      setPasskey(prefillPasskey);
    }
    openAndFocusForm();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openTrigger]);

  useEffect(() => {
    setSubmitError(null);
    setSuggestedSoftware(null);
    setSubmitSuccess(false);
  }, [softwareId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/reviews?softwareId=${encodeURIComponent(softwareId)}&page=1&limit=10`)
      .then((r) => r.json())
      .then((data: ReviewsSummaryResponse) => {
        if (!active || !data?.ok) return;
        setReviews(data.reviews || []);
        setRatingAvg(data.ratingAvg || 0);
        setRatingCount(data.ratingCount || 0);
        setDistribution(data.distribution || { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 });
        setPage(1);
        setHasMore(Boolean(data.hasMore));
        onStatsChange?.({ ratingAvg: data.ratingAvg || 0, ratingCount: data.ratingCount || 0 });
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [softwareId]);

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    const nextPage = page + 1;
    try {
      const resp = await fetch(
        `/api/reviews?softwareId=${encodeURIComponent(softwareId)}&page=${nextPage}&limit=10`
      );
      const data = (await resp.json()) as ReviewsSummaryResponse;
      if (data?.ok) {
        setReviews((prev) => {
          const seen = new Set(prev.map((x) => x.id));
          return [...prev, ...(data.reviews || []).filter((x) => !seen.has(x.id))];
        });
        setPage(nextPage);
        setHasMore(Boolean(data.hasMore));
      }
    } finally {
      setLoadingMore(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitError(null);
    setSuggestedSoftware(null);
    setSubmitSuccess(false);
    setSubmitting(true);

    try {
      const resp = await fetch('/api/reviews/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          softwareId,
          reviewerName: reviewerName.trim(),
          reviewerEmail: reviewerEmail.trim(),
          rating,
          comment: comment.trim(),
          passkey: passkey.trim().toUpperCase(),
        }),
      });
      const json = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        message?: string;
        suggestedSoftware?: { id: string; name: string };
        review?: SoftwareReviewPublic;
        ratingAvg?: number;
        ratingCount?: number;
        distribution?: Record<string, number>;
      };
      if (!resp.ok || !json.ok || !json.review) {
        if (
          (json.error === 'passkey_mismatch' || json.error === 'license_mismatch') &&
          json.suggestedSoftware?.id
        ) {
          setSuggestedSoftware(json.suggestedSoftware);
          setSubmitError(null);
        } else {
          setSuggestedSoftware(null);
          setSubmitError(json.message || 'Could not submit your review.');
        }
        return;
      }

      setReviews((prev) => [json.review!, ...prev]);
      const nextAvg = json.ratingAvg ?? ratingAvg;
      const nextCount = json.ratingCount ?? ratingCount + 1;
      setRatingAvg(nextAvg);
      setRatingCount(nextCount);
      if (json.distribution) setDistribution(json.distribution);
      onStatsChange?.({ ratingAvg: nextAvg, ratingCount: nextCount });

      setReviewerName('');
      setReviewerEmail('');
      setComment('');
      setRating(5);
      if (passkey.trim().toUpperCase().startsWith('TP-REV-')) {
        setPasskey('');
      }
      setShowForm(false);
      setSubmitSuccess(true);
      window.setTimeout(() => {
        successBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);
    } catch {
      setSubmitError('Network error while submitting your review.');
    } finally {
      setSubmitting(false);
    }
  };

  const activeStar = hoverRating || rating;

  return (
    <section
      id="section-reviews"
      className="scroll-mt-24 rounded-2xl border border-teal-900/15 dark:border-teal-500/20 bg-[#f2faf8]/92 dark:bg-[#081a1f]/92 backdrop-blur-xs p-5 sm:p-6 space-y-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-base sm:text-lg font-bold text-[#062326] dark:text-white flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-[#0d9488] dark:text-[#2ee6b8]" />
            <span>{c.title}</span>
          </h2>
          <p className="text-xs text-[#2c595d] dark:text-teal-200/70">
            {c.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (showForm) {
              setShowForm(false);
              setSubmitError(null);
              setSuggestedSoftware(null);
              setSubmitSuccess(false);
            } else {
              openAndFocusForm();
            }
          }}
          className="h-10 px-4.5 rounded-xl bg-linear-to-r from-[#0d9488] to-[#0f766e] hover:from-[#0f766e] hover:to-[#0b5e58] dark:from-[#10d9a0] dark:to-[#2ee6b8] dark:hover:from-[#2ee6b8] dark:hover:to-[#5ff0ca] text-white dark:text-slate-950 text-xs font-bold inline-flex items-center gap-2 shadow-sm shadow-teal-900/15 transition-all cursor-pointer shrink-0 active:scale-[0.98]"
        >
          {showForm ? (
            <MessageSquare className="w-4 h-4" />
          ) : (
            <Sparkles className="w-4 h-4" />
          )}
          <span>{showForm ? c.hideForm : c.writeBtn}</span>
        </button>
      </div>

      {/* Rating Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 rounded-xl border border-teal-900/10 dark:border-teal-500/15 bg-white/75 dark:bg-[#061519]/80 p-4 sm:p-5">
        <div className="sm:col-span-4 flex flex-col items-center justify-center text-center border-b sm:border-b-0 sm:border-r border-teal-900/10 dark:border-teal-500/15 pb-4 sm:pb-0 sm:pr-4">
          <p className="font-display text-4xl font-bold text-[#062326] dark:text-white tabular-nums">
            {ratingCount > 0 ? ratingAvg.toFixed(1) : '—'}
          </p>
          <div className="flex items-center gap-0.5 mt-1.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                className={`w-4 h-4 ${
                  ratingCount > 0 && n <= Math.round(ratingAvg)
                    ? 'text-amber-500 fill-amber-400'
                    : 'text-slate-300 dark:text-teal-900'
                }`}
              />
            ))}
          </div>
          <p className="text-xs text-[#2c595d] dark:text-teal-200/75 mt-1.5 tabular-nums">
            {ratingCount > 0 ? `${ratingAvg.toFixed(1)} ${c.outOf} · ${ratingCount} ${c.reviewCountSuffix}` : `0 ${c.reviewCountSuffix}`}
          </p>
        </div>

        <div className="sm:col-span-8 space-y-1.5 flex flex-col justify-center">
          {[5, 4, 3, 2, 1].map((starNum) => {
            const cnt = distribution[String(starNum)] || 0;
            const pct = ratingCount > 0 ? Math.round((cnt / ratingCount) * 100) : 0;
            return (
              <div key={starNum} className="flex items-center gap-2.5 text-xs">
                <span className="font-mono font-semibold text-[#062326] dark:text-teal-100 w-7 inline-flex items-center gap-0.5 tabular-nums">
                  {starNum}
                  <Star className="w-3 h-3 text-amber-500 fill-amber-400" />
                </span>
                <div className="flex-1 h-2 rounded-full bg-teal-900/10 dark:bg-teal-500/15 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-amber-400 dark:bg-amber-400 transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="font-mono text-[11px] text-[#2c595d] dark:text-teal-200/70 w-8 text-right tabular-nums">
                  {cnt}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Review Submission Form (expanded) OR Quick-Review Composer (compact, matching desired layout) */}
      {showForm ? (
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="rounded-xl border border-teal-700/25 dark:border-[#10d9a0]/35 bg-white/95 dark:bg-[#061519]/95 p-4 sm:p-5 space-y-4 shadow-sm"
        >
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#062326] dark:text-teal-100 block">
              {c.ratingLabel} *
            </label>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onMouseEnter={() => setHoverRating(n)}
                  onMouseLeave={() => setHoverRating(0)}
                  onClick={() => setRating(n)}
                  aria-label={`${n} stars`}
                  className="p-1 cursor-pointer transition-transform hover:scale-110"
                >
                  <Star
                    className={`w-7 h-7 ${
                      n <= activeStar
                        ? 'text-amber-500 fill-amber-400'
                        : 'text-slate-300 dark:text-slate-700'
                    }`}
                  />
                </button>
              ))}
              <span className="ml-2 font-mono text-xs font-bold text-[#062326] dark:text-white tabular-nums">
                {rating}/5
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#062326] dark:text-teal-100 block">
                {c.nameLabel} *
              </label>
              <input
                ref={nameInputRef}
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={reviewerName}
                onChange={(e) => setReviewerName(e.target.value)}
                placeholder={c.namePlaceholder}
                className="w-full h-10 px-3 rounded-xl border border-teal-900/15 dark:border-teal-500/25 bg-[#f7fcfa] dark:bg-[#081a1f] text-sm text-[#062326] dark:text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#062326] dark:text-teal-100 block">
                {c.emailLabel}
              </label>
              <input
                type="email"
                maxLength={200}
                value={reviewerEmail}
                onChange={(e) => setReviewerEmail(e.target.value)}
                placeholder={c.emailPlaceholder}
                className="w-full h-10 px-3 rounded-xl border border-teal-900/15 dark:border-teal-500/25 bg-[#f7fcfa] dark:bg-[#081a1f] text-sm text-[#062326] dark:text-white"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#062326] dark:text-teal-100 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-[#0d9488] dark:text-[#2ee6b8]" />
              <span>{c.passkeyLabel} *</span>
            </label>
            <input
              type="text"
              required
              value={passkey}
              onChange={(e) => setPasskey(e.target.value.toUpperCase())}
              placeholder={c.passkeyPlaceholder}
              className="w-full h-10 px-3 rounded-xl border border-teal-900/15 dark:border-teal-500/25 bg-[#f7fcfa] dark:bg-[#081a1f] text-sm font-mono text-[#062326] dark:text-white"
            />
            <p className="text-[11px] text-[#2c595d] dark:text-teal-200/70">
              {pricingMode === 'paid_download' ? c.passkeyHintPaid : `${c.passkeyHintFree} ${c.passkeyHintPaid}`}
            </p>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#062326] dark:text-teal-100 block">
              {c.commentLabel} *
            </label>
            <textarea
              required
              minLength={5}
              maxLength={1500}
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={`${c.commentPlaceholder} (${softwareName})`}
              className="w-full p-3 rounded-xl border border-teal-900/15 dark:border-teal-500/25 bg-[#f7fcfa] dark:bg-[#081a1f] text-sm text-[#062326] dark:text-white leading-relaxed"
            />
          </div>

          {suggestedSoftware && (
            <div className="rounded-xl border border-amber-300/80 dark:border-amber-700/60 bg-amber-50/95 dark:bg-amber-950/40 px-3.5 py-3 text-xs space-y-2.5">
              <div className="flex items-start gap-2 text-amber-900 dark:text-amber-200">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <div className="space-y-0.5">
                  <p className="font-bold">{c.mismatchTitle}</p>
                  <p className="leading-relaxed">
                    {c.mismatchBody(softwareName, suggestedSoftware.name)}
                  </p>
                </div>
              </div>
              <Link
                to={`/software/${encodeURIComponent(suggestedSoftware.id)}#section-reviews`}
                state={{
                  prefillReviewKey: passkey.trim().toUpperCase(),
                  openReviewForm: true,
                }}
                className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] transition-colors"
              >
                <span>{c.mismatchBtn(suggestedSoftware.name)}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}

          {submitError && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/90 dark:bg-red-950/35 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="h-10 px-5 rounded-xl bg-[#07262a] hover:bg-[#0c3a40] dark:bg-[#10d9a0] dark:hover:bg-[#2ee6b8] text-[#2ee6b8] dark:text-slate-950 text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{submitting ? c.submitting : c.submitBtn}</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="rounded-xl border border-dashed border-teal-700/30 dark:border-[#10d9a0]/35 bg-white/85 dark:bg-[#061519]/85 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-teal-600/12 dark:bg-[#10d9a0]/15 border border-teal-700/15 dark:border-[#10d9a0]/25 flex items-center justify-center shrink-0">
                <MessageSquarePlus className="w-4.5 h-4.5 text-[#0d9488] dark:text-[#2ee6b8]" />
              </div>
              <div className="min-w-0">
                <p className="font-display text-sm font-bold text-[#062326] dark:text-white">
                  {c.quickPromptTitle}
                </p>
                <div className="flex items-center gap-0.5 mt-0.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => openAndFocusForm(n)}
                      aria-label={`Rate ${n} stars`}
                      className="p-0.5 cursor-pointer transition-transform hover:scale-115"
                    >
                      <Star className="w-4 h-4 text-amber-400/75 hover:text-amber-500 hover:fill-amber-400 transition-colors" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openAndFocusForm()}
            className="w-full h-11 px-4 rounded-xl border border-teal-900/15 dark:border-teal-500/25 bg-[#f7fcfa] hover:bg-white dark:bg-[#081a1f] dark:hover:bg-[#0c2329] text-left flex items-center justify-between gap-3 transition-all cursor-pointer group"
          >
            <span className="text-xs sm:text-sm text-[#2c595d]/80 dark:text-teal-200/65 truncate">
              {c.quickPromptPlaceholder}
            </span>
            <span className="h-7 px-3 rounded-lg bg-[#0d9488] group-hover:bg-[#0f766e] dark:bg-[#10d9a0] dark:group-hover:bg-[#2ee6b8] text-white dark:text-slate-950 text-[11px] font-bold inline-flex items-center gap-1 shrink-0 transition-colors">
              <Send className="w-3 h-3" />
              <span>{c.quickPromptBtn}</span>
            </span>
          </button>
        </div>
      )}

      {/* Thank You Banner (shown cleanly between quick-composer and published reviews after submit) */}
      {submitSuccess && (
        <div
          ref={successBannerRef}
          className="flex items-center gap-2 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/95 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{c.successMsg}</span>
        </div>
      )}

      {/* Published Reviews List (no public dates shown; masked email + geometric symbol avatar) */}
      {loading ? (
        <p className="text-xs text-[#2c595d] dark:text-teal-200/70 py-4 text-center">
          {c.loading}
        </p>
      ) : reviews.length === 0 ? (
        <p className="text-sm text-[#2c595d] dark:text-teal-200/70 py-6 text-center rounded-xl border border-dashed border-teal-900/15 dark:border-teal-500/20">
          {c.noReviews}
        </p>
      ) : (
        <div className="space-y-3">
          {reviews.map((rev) => (
            <article
              key={rev.id}
              className="rounded-xl border border-teal-900/10 dark:border-teal-500/15 bg-white/80 dark:bg-[#061519]/80 p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <ReviewAvatar seed={rev.avatarSeed} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-bold text-[#062326] dark:text-white truncate">
                        {rev.reviewerName}
                      </span>
                      {rev.verified ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600/15 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300 text-[10px] font-bold">
                          <ShieldCheck className="w-3 h-3" />
                          {c.verifiedBadge}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-600/10 text-teal-800 dark:bg-teal-400/15 dark:text-teal-200 text-[10px] font-semibold">
                          {c.freePassBadge}
                        </span>
                      )}
                    </div>
                    {rev.maskedEmail && (
                      <p className="font-mono text-[11px] text-[#2c595d]/80 dark:text-teal-200/60 truncate">
                        {rev.maskedEmail}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-0.5 shrink-0 pt-0.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star
                      key={n}
                      className={`w-3.5 h-3.5 ${
                        n <= rev.rating
                          ? 'text-amber-500 fill-amber-400'
                          : 'text-slate-300 dark:text-slate-700'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <p className="text-sm text-[#1e4347] dark:text-slate-200 leading-relaxed whitespace-pre-line">
                {rev.comment}
              </p>

              {rev.adminReply && (
                <div className="rounded-lg border-l-2 border-[#0d9488] dark:border-[#2ee6b8] bg-[#e9f7f4]/80 dark:bg-[#0c2329]/80 px-3 py-2 text-xs space-y-0.5">
                  <p className="font-semibold text-[#062326] dark:text-[#2ee6b8]">
                    {c.adminReplyLabel}
                  </p>
                  <p className="text-[#1e4347] dark:text-slate-300 whitespace-pre-line">
                    {rev.adminReply}
                  </p>
                </div>
              )}
            </article>
          ))}

          {hasMore && (
            <div className="pt-2 flex justify-center">
              <button
                type="button"
                onClick={() => void handleLoadMore()}
                disabled={loadingMore}
                className="h-9 px-5 rounded-xl border border-teal-900/20 dark:border-teal-500/25 bg-white/80 hover:bg-white dark:bg-[#0c2329] dark:hover:bg-[#103038] text-xs font-semibold text-[#062326] dark:text-teal-100 transition-colors cursor-pointer disabled:opacity-50"
              >
                {loadingMore ? c.loading : c.loadMore}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
