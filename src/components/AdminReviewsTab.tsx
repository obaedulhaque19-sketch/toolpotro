import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  MessageSquareReply,
  RefreshCw,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { ReviewAvatar } from './ReviewAvatar';
import type { SoftwareItem, SoftwareReviewAdmin } from '../types';

interface AdminReviewsTabProps {
  getAuthToken: () => Promise<string | null>;
  softwareList: SoftwareItem[];
  onLogModeratorAction: (entry: {
    action: string;
    targetType: 'review';
    targetId: string;
    targetLabel: string;
    before?: unknown;
    after?: unknown;
    note?: string;
  }) => Promise<void>;
}

export function AdminReviewsTab({
  getAuthToken,
  softwareList,
  onLogModeratorAction,
}: AdminReviewsTabProps) {
  const [reviews, setReviews] = useState<SoftwareReviewAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const [softwareFilter, setSoftwareFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'hidden'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');

  const showBanner = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  const fetchReviews = useCallback(
    async (forceRefresh = false) => {
      if (forceRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const token = await getAuthToken();
        if (!token) {
          showBanner('error', 'Authentication required to load reviews.');
          return;
        }
        const url = forceRefresh ? '/api/admin/reviews?refresh=1' : '/api/admin/reviews';
        const res = await fetch(url, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          reviews?: SoftwareReviewAdmin[];
          message?: string;
        };
        if (!res.ok || !Array.isArray(data.reviews)) {
          showBanner('error', data.message || 'Could not load reviews.');
          return;
        }
        setReviews(data.reviews);
        if (forceRefresh) {
          showBanner('success', 'Reviews refreshed from database and cache updated.');
        }
      } catch {
        showBanner('error', 'Network error while loading reviews.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [getAuthToken]
  );

  useEffect(() => {
    void fetchReviews(false);
  }, [fetchReviews]);

  const softwareOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const sw of softwareList) {
      map.set(sw.id, sw.name || sw.slug || sw.id);
    }
    for (const r of reviews) {
      if (!map.has(r.softwareId)) {
        map.set(r.softwareId, r.softwareName || r.softwareId);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [softwareList, reviews]);

  const stats = useMemo(() => {
    const total = reviews.length;
    const published = reviews.filter((r) => r.status === 'published').length;
    const hidden = total - published;
    const verifiedPaid = reviews.filter((r) => r.sourceType === 'paid_license').length;
    const avg =
      published > 0
        ? (
            reviews
              .filter((r) => r.status === 'published')
              .reduce((sum, r) => sum + (Number(r.rating) || 0), 0) / published
          ).toFixed(1)
        : '0.0';
    return { total, published, hidden, verifiedPaid, avg };
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reviews.filter((r) => {
      if (softwareFilter !== 'all' && r.softwareId !== softwareFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.reviewerName.toLowerCase().includes(q) ||
        r.reviewerEmail.toLowerCase().includes(q) ||
        r.passkeyRef.toLowerCase().includes(q) ||
        r.softwareName.toLowerCase().includes(q) ||
        r.comment.toLowerCase().includes(q)
      );
    });
  }, [reviews, softwareFilter, statusFilter, searchQuery]);

  const handleToggleStatus = async (review: SoftwareReviewAdmin) => {
    const nextStatus = review.status === 'published' ? 'hidden' : 'published';
    setBusyId(review.id);
    try {
      const token = await getAuthToken();
      if (!token) {
        showBanner('error', 'Authentication expired. Please sign in again.');
        return;
      }
      const res = await fetch(`/api/admin/reviews/${encodeURIComponent(review.id)}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        review?: SoftwareReviewAdmin;
        message?: string;
      };
      if (!res.ok || !data.review) {
        showBanner('error', data.message || 'Could not update review status.');
        return;
      }
      const updated = data.review;
      setReviews((prev) => prev.map((item) => (item.id === review.id ? updated : item)));
      showBanner(
        'success',
        nextStatus === 'published'
          ? `Review by "${review.reviewerName}" is now published.`
          : `Review by "${review.reviewerName}" is now hidden.`
      );
      await onLogModeratorAction({
        action: nextStatus === 'published' ? 'review_publish' : 'review_hide',
        targetType: 'review',
        targetId: review.id,
        targetLabel: `${review.softwareName} — ${review.reviewerName}`,
        before: review,
        after: updated,
      });
    } catch {
      showBanner('error', 'Network error while updating review.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveReply = async (review: SoftwareReviewAdmin) => {
    setBusyId(review.id);
    try {
      const token = await getAuthToken();
      if (!token) {
        showBanner('error', 'Authentication expired. Please sign in again.');
        return;
      }
      const trimmed = replyDraft.trim();
      const res = await fetch(`/api/admin/reviews/${encodeURIComponent(review.id)}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ adminReply: trimmed }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        review?: SoftwareReviewAdmin;
        message?: string;
      };
      if (!res.ok || !data.review) {
        showBanner('error', data.message || 'Could not save reply.');
        return;
      }
      const updated = data.review;
      setReviews((prev) => prev.map((item) => (item.id === review.id ? updated : item)));
      setReplyingId(null);
      setReplyDraft('');
      showBanner('success', trimmed ? 'Admin reply saved.' : 'Admin reply removed.');
      await onLogModeratorAction({
        action: 'review_reply',
        targetType: 'review',
        targetId: review.id,
        targetLabel: `${review.softwareName} — ${review.reviewerName}`,
        before: review,
        after: updated,
      });
    } catch {
      showBanner('error', 'Network error while saving reply.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteReview = async (review: SoftwareReviewAdmin) => {
    setBusyId(review.id);
    try {
      const token = await getAuthToken();
      if (!token) {
        showBanner('error', 'Authentication expired. Please sign in again.');
        return;
      }
      const res = await fetch(`/api/admin/reviews/${encodeURIComponent(review.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
      };
      if (!res.ok) {
        showBanner('error', data.message || 'Could not delete review.');
        return;
      }
      setReviews((prev) => prev.filter((item) => item.id !== review.id));
      setConfirmDeleteId(null);
      showBanner('success', `Deleted review by "${review.reviewerName}".`);
      await onLogModeratorAction({
        action: 'review_delete',
        targetType: 'review',
        targetId: review.id,
        targetLabel: `${review.softwareName} — ${review.reviewerName}`,
        before: review,
      });
    } catch {
      showBanner('error', 'Network error while deleting review.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
              : 'border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
          <p className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">Total Reviews</p>
          <p className="font-mono text-xl font-bold text-slate-900 dark:text-zinc-50 mt-0.5">
            {stats.total}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
          <p className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">Published</p>
          <p className="font-mono text-xl font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
            {stats.published}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
          <p className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">Hidden</p>
          <p className="font-mono text-xl font-bold text-amber-700 dark:text-amber-400 mt-0.5">
            {stats.hidden}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
          <p className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">Verified Buyers</p>
          <p className="font-mono text-xl font-bold text-teal-700 dark:text-teal-400 mt-0.5">
            {stats.verifiedPaid}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 col-span-2 md:col-span-1">
          <p className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">Average Rating</p>
          <p className="font-mono text-xl font-bold text-slate-900 dark:text-zinc-50 mt-0.5 flex items-center gap-1.5">
            <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
            {stats.avg}
          </p>
        </div>
      </div>

      {/* Filters & Cache Refresh */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, email, passkey, license key, or comment..."
            className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
          />
        </div>

        <select
          value={softwareFilter}
          onChange={(e) => setSoftwareFilter(e.target.value)}
          className="h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 text-xs font-medium text-slate-800 dark:text-zinc-100"
        >
          <option value="all">All Software</option>
          {softwareOptions.map((sw) => (
            <option key={sw.id} value={sw.id}>
              {sw.name}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200/70 dark:border-zinc-800">
          {(['all', 'published', 'hidden'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold capitalize transition-colors cursor-pointer ${
                statusFilter === status
                  ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-50 shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void fetchReviews(true)}
          disabled={refreshing}
          className="h-10 px-4 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-700 text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Reviews List */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-zinc-50">
            Customer Reviews ({filteredReviews.length})
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
            Full email, passkey/license key &amp; date are visible only to staff.
          </p>
        </div>

        {loading ? (
          <div className="p-10 text-center text-xs text-slate-500 dark:text-zinc-400">
            Loading reviews...
          </div>
        ) : filteredReviews.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500 dark:text-zinc-400">
            No reviews found matching your filter.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-zinc-800/80">
            {filteredReviews.map((review) => {
              const isBusy = busyId === review.id;
              const isReplying = replyingId === review.id;
              const isConfirmingDelete = confirmDeleteId === review.id;
              const dateLabel = review.createdAtMs
                ? new Date(review.createdAtMs).toLocaleString()
                : 'Unknown';

              return (
                <div key={review.id} className="p-5 space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    {/* Left: Avatar + Reviewer + Private Metadata */}
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <ReviewAvatar seed={review.avatarSeed} size="sm" />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                            {review.reviewerName}
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-amber-500">
                            {Array.from({ length: 5 }).map((_, idx) => (
                              <Star
                                key={idx}
                                className={`w-3.5 h-3.5 ${
                                  idx < review.rating
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-slate-300 dark:text-zinc-700'
                                }`}
                              />
                            ))}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                              review.sourceType === 'paid_license'
                                ? 'bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300'
                                : 'bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300'
                            }`}
                          >
                            {review.sourceType === 'paid_license' ? 'Verified Buyer' : 'Free User'}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                              review.status === 'published'
                                ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                                : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {review.status === 'published' ? 'Published' : 'Hidden'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-zinc-400">
                          <span className="font-semibold text-slate-700 dark:text-zinc-300">
                            {review.softwareName || review.softwareId}
                          </span>
                          <span className="font-mono break-all">{review.reviewerEmail}</span>
                          <span className="font-mono inline-flex items-center gap-1 text-slate-600 dark:text-zinc-300">
                            <KeyRound className="w-3 h-3" />
                            {review.passkeyRef}
                          </span>
                          <span>{dateLabel}</span>
                        </div>

                        <p className="text-xs leading-relaxed text-slate-800 dark:text-zinc-200 whitespace-pre-wrap pt-1">
                          {review.comment}
                        </p>

                        {review.adminReply && !isReplying && (
                          <div className="mt-2 rounded-xl border border-teal-200/80 dark:border-teal-900/60 bg-teal-50/70 dark:bg-teal-950/30 px-3.5 py-2.5 text-xs">
                            <p className="text-[10px] font-bold uppercase tracking-wide text-teal-800 dark:text-teal-300 mb-0.5">
                              Developer Reply
                            </p>
                            <p className="text-slate-800 dark:text-zinc-200 whitespace-pre-wrap">
                              {review.adminReply}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Right: Moderation Actions */}
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggleStatus(review)}
                        className={`h-8 px-3 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                          review.status === 'published'
                            ? 'border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                            : 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {review.status === 'published' ? (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            <span>Hide</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            <span>Publish</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          if (isReplying) {
                            setReplyingId(null);
                            setReplyDraft('');
                          } else {
                            setReplyingId(review.id);
                            setReplyDraft(review.adminReply || '');
                          }
                        }}
                        className="h-8 px-3 rounded-lg border border-slate-200 dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <MessageSquareReply className="w-3.5 h-3.5" />
                        <span>{review.adminReply ? 'Edit Reply' : 'Reply'}</span>
                      </button>

                      {isConfirmingDelete ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteReview(review)}
                            className="h-8 px-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Confirm</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(null)}
                            className="h-8 px-2 rounded-lg border border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 cursor-pointer"
                            aria-label="Cancel delete"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(review.id)}
                          className="h-8 px-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          title="Delete review"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Inline Reply Editor */}
                  {isReplying && (
                    <div className="ml-0 sm:ml-11 pt-1 space-y-2">
                      <textarea
                        value={replyDraft}
                        onChange={(e) => setReplyDraft(e.target.value)}
                        rows={2}
                        maxLength={1000}
                        placeholder="Write a public reply from Toolpotro (leave blank to clear existing reply)..."
                        className="w-full px-3 py-2 rounded-xl border border-teal-300 dark:border-teal-800 bg-white dark:bg-zinc-950 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleSaveReply(review)}
                          className="h-8 px-3.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {isBusy ? 'Saving...' : 'Save Reply'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setReplyingId(null);
                            setReplyDraft('');
                          }}
                          className="h-8 px-3 rounded-lg border border-slate-200 dark:border-zinc-700 text-[11px] font-semibold text-slate-600 dark:text-zinc-300 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <span className="text-[10px] text-slate-400 ml-auto">
                          {replyDraft.length}/1000
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
