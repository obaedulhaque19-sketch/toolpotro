import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  increment,
  limit,
  writeBatch,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  Download,
  HardDrive,
  KeyRound,
  Laptop,
  Calendar,
  Tag,
  ShieldCheck,
  Package,
  Share2,
  X,
  Maximize2,
  Clock,
  Sparkles,
  Image as ImageIcon,
  FileText,
  ListChecks,
  Star,
  Video,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { PaymentBrandLogo, SendMoneyInstruction } from '../components/PaymentBrandLogo';
import { PlatformIcon } from '../components/PlatformIcon';
import { LiteYouTubeEmbed } from '../components/LiteYouTubeEmbed';
import { SmartImage } from '../components/SmartImage';
import { SoftwareReviewsSection } from '../components/SoftwareReviewsSection';
import { extractYouTubeVideoId, toSafeYouTubeEmbedUrl } from '../utils/youtube';
import { isSafeInstallGuideImageUrl, parseInstallGuideStepItems } from '../utils/installGuide';
import { getPlanBadgeText, getPlanHighlightMeta, hasCompareAtPrice } from '../utils/plans';
import { prioritizeImageUrls } from '../utils/progressiveImages';
import type {
  CouponCode,
  InstallGuideStepItem,
  PaymentDisplaySettings,
  PaymentMethod,
  SoftwareItem,
  SubscriptionPlan,
} from '../types';

function generateLicenseKeyCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const seg = () =>
    Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `TP-${seg()}-${seg()}-${seg()}`;
}

export function SoftwareDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { t, language } = useApp();
  const navReviewState = (location.state as { prefillReviewKey?: string; openReviewForm?: boolean } | null) || null;

  const [item, setItem] = useState<SoftwareItem | null>(null);
  const [relatedItems, setRelatedItems] = useState<SoftwareItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [iconError, setIconError] = useState(false);

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<CouponCode | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);
  const [showCheckoutCoupon, setShowCheckoutCoupon] = useState(false);

  const [downloading, setDownloading] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [reviewStats, setReviewStats] = useState<{ ratingAvg: number; ratingCount: number }>({
    ratingAvg: 0,
    ratingCount: 0,
  });
  const [issuedFreePasskey, setIssuedFreePasskey] = useState<string>('');
  const [copiedPasskey, setCopiedPasskey] = useState(false);
  const [reviewTriggerCount, setReviewTriggerCount] = useState(0);

  // Payment Settings & Subscription Plans State
  const [paymentSettings, setPaymentSettings] = useState<PaymentDisplaySettings>({
    bkashNumber: '',
    nagadNumber: '',
    bkashEnabled: true,
    nagadEnabled: true,
    paymentNote: '',
    defaultGraceHours: 2,
  });
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'bkash' | 'nagad'>('bkash');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [senderPhone, setSenderPhone] = useState('');
  const [trxId, setTrxId] = useState('');
  const [checkoutSubmitting, setCheckoutSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [copiedPayNum, setCopiedPayNum] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [orderResult, setOrderResult] = useState<{
    orderId: string;
    licenseKey: string;
    status: 'verified' | 'provisional';
    mismatchReason?: string;
    planName: string;
    originalAmount?: number;
    discountAmount?: number;
    amount: number;
    couponCode?: string;
    currency: 'BDT' | 'USD';
    graceUntilMs: number;
  } | null>(null);

  // Screenshots Lightbox & Linked Versions State
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const galleryRef = useRef<HTMLDivElement>(null);
  const [linkedSoftwareItems, setLinkedSoftwareItems] = useState<SoftwareItem[]>([]);
  const [showLicenseUnlockBox, setShowLicenseUnlockBox] = useState(false);
  const [unlockKeyInput, setUnlockKeyInput] = useState('');
  const [unlockChecking, setUnlockChecking] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlockedByKey, setUnlockedByKey] = useState(false);
  const [showPlansModal, setShowPlansModal] = useState(false);
  const [stepImagePreview, setStepImagePreview] = useState<{ src: string; alt: string } | null>(
    null
  );

  useEffect(() => {
    if (!stepImagePreview) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setStepImagePreview(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stepImagePreview]);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setIconError(false);
    setLightboxIndex(null);
    setStepImagePreview(null);
    setUnlockedByKey(false);
    setShowLicenseUnlockBox(false);
    setUnlockKeyInput('');
    setUnlockError(null);
    const path = `software/${id}`;
    const unsubscribe = onSnapshot(
      doc(db, 'software', id),
      async (snap) => {
        if (!snap.exists()) {
          try {
            const redirSnap = await getDoc(doc(db, 'settings', 'redirects'));
            const map = redirSnap.exists()
              ? (redirSnap.data()?.redirects as Record<string, string> | undefined)
              : undefined;
            const nextSlug = map?.[id];
            if (nextSlug && nextSlug !== id) {
              navigate(`/software/${nextSlug}`, { replace: true });
              return;
            }
          } catch {
            // Fall through to notFound
          }
          setNotFound(true);
          setItem(null);
        } else {
          setItem({ id: snap.id, ...(snap.data() as Omit<SoftwareItem, 'id'>) });
          setNotFound(false);
        }
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.GET, path);
      }
    );
    return () => unsubscribe();
  }, [id, navigate]);

  useEffect(() => {
    if (item) {
      document.title = `${item.name} (${item.version}) — Toolpotro`;
    }
    return () => {
      document.title = 'Toolpotro — Verified Software, Apps & Extensions';
    };
  }, [item]);

  // Fetch "Discover more" items
  useEffect(() => {
    const q = query(
      collection(db, 'software'),
      where('status', '==', 'active'),
      limit(6)
    );
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SoftwareItem, 'id'>) }))
          .filter((s) => s.id !== id)
          .slice(0, 4);
        setRelatedItems(list);
      },
      () => {}
    );
    return () => unsubscribe();
  }, [id]);

  // Fetch linked platform editions of the same software (e.g. PC / Android / Chrome)
  useEffect(() => {
    const linkedIds = item?.linkedSoftwareIds?.filter((lid) => lid && lid !== item.id).slice(0, 10) || [];
    if (linkedIds.length === 0) {
      setLinkedSoftwareItems([]);
      return;
    }

    let cancelled = false;
    Promise.all(
      linkedIds.map((lid) =>
        getDoc(doc(db, 'software', lid))
          .then((snap) =>
            snap.exists() ? ({ id: snap.id, ...(snap.data() as Omit<SoftwareItem, 'id'>) } as SoftwareItem) : null
          )
          .catch(() => null)
      )
    ).then((results) => {
      if (cancelled) return;
      setLinkedSoftwareItems(
        results.filter((entry): entry is SoftwareItem => Boolean(entry && entry.status === 'active'))
      );
    });

    return () => {
      cancelled = true;
    };
  }, [item?.id, item?.linkedSoftwareIds]);

  // Fetch admin payment display settings (bKash / Nagad personal numbers)
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'settings', 'payment'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setPaymentSettings({
            bkashNumber: typeof d?.bkashNumber === 'string' ? d.bkashNumber.trim() : '',
            nagadNumber: typeof d?.nagadNumber === 'string' ? d.nagadNumber.trim() : '',
            bkashEnabled: d?.bkashEnabled !== false,
            nagadEnabled: d?.nagadEnabled !== false,
            paymentNote: typeof d?.paymentNote === 'string' ? d.paymentNote.trim() : '',
            defaultGraceHours: Number(d?.defaultGraceHours ?? 2),
          });
        }
      },
      () => {}
    );
    return () => unsub();
  }, []);

  // Initialize selected plan and support ?buy=license deep link
  useEffect(() => {
    if (!item) return;
    if (item.plans && item.plans.length > 0 && !item.plans.some((p) => p.id === selectedPlanId)) {
      setSelectedPlanId(item.plans[0].id);
    }
    if (searchParams.get('buy') === 'license') {
      const mode =
        item.pricingMode ||
        (item.price > 0 || (item.plans?.length ?? 0) > 0 ? 'paid_download' : 'free');
      if (mode !== 'free') {
        setShowCheckoutModal(true);
      }
    }
  }, [item, searchParams, selectedPlanId]);

  // Keep payment method synced to enabled providers
  useEffect(() => {
    if (!paymentSettings.bkashEnabled && paymentSettings.nagadEnabled) {
      setPaymentMethod('nagad');
    } else if (paymentSettings.bkashEnabled && !paymentSettings.nagadEnabled) {
      setPaymentMethod('bkash');
    }
  }, [paymentSettings.bkashEnabled, paymentSettings.nagadEnabled]);

  const galleryImages = useMemo(() => {
    if (!item) return [];
    if (item.screenshots && item.screenshots.length > 0) {
      return item.screenshots;
    }
    return item.thumbnailUrl ? [item.thumbnailUrl] : [];
  }, [item]);

  const validGuideVideos = useMemo(() => {
    if (!item?.guideVideos || item.guideVideos.length === 0) return [];
    return item.guideVideos
      .map((vid) => {
        const videoId = extractYouTubeVideoId(vid.embedInput);
        const embedUrl = toSafeYouTubeEmbedUrl(vid.embedInput);
        if (!videoId || !embedUrl || !vid.title.trim()) return null;
        return {
          ...vid,
          videoId,
          embedUrl,
        };
      })
      .filter((vid): vid is NonNullable<typeof vid> => vid !== null);
  }, [item?.guideVideos]);

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  useEffect(() => {
    if (!item || location.hash !== '#section-reviews') return;
    const timer = window.setTimeout(() => {
      scrollToSection('section-reviews');
    }, 150);
    return () => window.clearTimeout(timer);
  }, [item, location.hash]);

  // Keyboard navigation + priority preloading for current and adjacent lightbox screenshots
  useEffect(() => {
    if (lightboxIndex === null || galleryImages.length === 0) return;
    const prevIdx = (lightboxIndex - 1 + galleryImages.length) % galleryImages.length;
    const nextIdx = (lightboxIndex + 1) % galleryImages.length;
    prioritizeImageUrls([
      galleryImages[lightboxIndex],
      galleryImages[nextIdx],
      galleryImages[prevIdx],
    ]);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIndex(null);
      if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev + 1) % galleryImages.length
        );
      }
      if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) =>
          prev === null
            ? null
            : (prev - 1 + galleryImages.length) % galleryImages.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, galleryImages]);

  const pricingMode = useMemo(() => {
    if (!item) return 'free';
    return (
      item.pricingMode ||
      (item.price > 0 || (item.plans && item.plans.length > 0) ? 'paid_download' : 'free')
    );
  }, [item]);

  const currencySymbol = item?.currency === 'BDT' ? '৳' : '$';
  const currencyCode = item?.currency === 'BDT' ? 'BDT' : 'USD';

  const selectedPlan: SubscriptionPlan | null = useMemo(() => {
    if (!item?.plans || item.plans.length === 0) return null;
    return item.plans.find((p) => p.id === selectedPlanId) || item.plans[0];
  }, [item?.plans, selectedPlanId]);

  const basePrice = useMemo(() => {
    if (!item) return 0;
    if (selectedPlan) return Number(selectedPlan.price) || 0;
    return Number(item.price) || 0;
  }, [item, selectedPlan]);

  const finalPrice = useMemo(() => {
    if (!item) return 0;
    if (!appliedCoupon || basePrice <= 0) return basePrice;
    if (appliedCoupon.discountType === 'percentage') {
      return Math.max(0, Number((basePrice * (1 - appliedCoupon.discountValue / 100)).toFixed(2)));
    }
    return Math.max(0, Number((basePrice - appliedCoupon.discountValue).toFixed(2)));
  }, [item, basePrice, appliedCoupon]);

  const formattedDate = useMemo(() => {
    if (!item?.updatedAt) return '—';
    const raw = item.updatedAt as { toDate?: () => Date } | string | Date;
    const dateObj =
      typeof raw === 'object' && raw !== null && 'toDate' in raw && typeof raw.toDate === 'function'
        ? raw.toDate()
        : new Date(raw as string | Date);
    if (Number.isNaN(dateObj.getTime())) return '—';
    return dateObj.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }, [item?.updatedAt]);

  const handleApplyCoupon = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!item) return;
    const code = couponInput.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!code || code.length < 2) {
      setCouponError(t.details.couponInvalid);
      return;
    }

    setCheckingCoupon(true);
    setCouponError(null);

    try {
      // Single-document read instead of collection query to minimize Firestore reads
      const couponSnap = await getDoc(doc(db, 'coupons', code));
      if (!couponSnap.exists()) {
        setCouponError(t.details.couponInvalid);
        setCheckingCoupon(false);
        return;
      }

      const coupon: CouponCode = {
        id: couponSnap.id,
        ...(couponSnap.data() as Omit<CouponCode, 'id'>),
      };

      if (!coupon.active) {
        setCouponError(t.details.couponInvalid);
        setCheckingCoupon(false);
        return;
      }

      const todayDhaka = (() => {
        try {
          return new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Dhaka',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
          }).format(new Date());
        } catch {
          return new Date().toISOString().slice(0, 10);
        }
      })();
      if (coupon.expiryDate && coupon.expiryDate < todayDhaka) {
        setCouponError(t.details.couponExpired);
        setCheckingCoupon(false);
        return;
      }

      if (coupon.usedCount >= coupon.usageLimit) {
        setCouponError(t.details.couponLimitReached);
        setCheckingCoupon(false);
        return;
      }

      if (coupon.scope === 'specific' && !coupon.targetSoftwareIds.includes(item.id)) {
        setCouponError(t.details.couponNotApplicable);
        setCheckingCoupon(false);
        return;
      }

      setAppliedCoupon(coupon);
      setCouponError(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `coupons/${code}`);
    } finally {
      setCheckingCoupon(false);
    }
  };

  const triggerFileDownload = () => {
    if (!item) return;
    const anchor = document.createElement('a');
    anchor.href = item.downloadUrl;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.download = `${item.slug}-${item.version}${item.fileType === 'Store Link' ? '' : item.fileType}`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  };

  const handleDirectDownload = async () => {
    if (!item || downloading) return;
    setDownloading(true);
    setDownloadSuccess(false);

    try {
      await updateDoc(doc(db, 'software', item.id), {
        downloadsCount: increment(1),
        updatedAt: serverTimestamp(),
      });

      const eventId = `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      await setDoc(doc(db, 'downloadEvents', eventId), {
        softwareId: item.id,
        softwareName: item.name,
        platform: item.platform,
        ...(appliedCoupon ? { couponCode: appliedCoupon.code } : {}),
        finalPrice: pricingMode === 'freemium_license' ? 0 : finalPrice,
        createdAt: serverTimestamp(),
      });

      if (appliedCoupon && pricingMode !== 'freemium_license') {
        await updateDoc(doc(db, 'coupons', appliedCoupon.id), {
          usedCount: increment(1),
          updatedAt: serverTimestamp(),
        });
      }

      triggerFileDownload();
      setDownloadSuccess(true);

      // Non-blocking: issue a single-use free review passkey for free / freemium downloads
      if (pricingMode === 'free' || pricingMode === 'freemium_license') {
        fetch('/api/reviews/issue-free-token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ softwareId: item.id }),
        })
          .then((r) => r.json())
          .then((data: { ok?: boolean; token?: string }) => {
            if (data?.ok && data.token) {
              setIssuedFreePasskey(data.token);
            }
          })
          .catch(() => {});
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `software/${item.id}`);
    } finally {
      setDownloading(false);
    }
  };

  const openCheckoutModal = (planId?: string) => {
    if (planId) setSelectedPlanId(planId);
    setShowPlansModal(false);
    setOrderResult(null);
    setCheckoutError(null);
    setShowCheckoutModal(true);
  };

  const handleUnlockWithLicenseKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!item || unlockChecking) return;
    const cleanKey = unlockKeyInput.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (!/^[A-Z0-9-]{8,64}$/.test(cleanKey)) {
      setUnlockError(t.details.unlockInvalid);
      return;
    }

    setUnlockChecking(true);
    setUnlockError(null);
    try {
      const licSnap = await getDoc(doc(db, 'licenses', cleanKey));
      if (!licSnap.exists()) {
        setUnlockError(t.details.unlockInvalid);
        return;
      }

      const licData = licSnap.data() as {
        softwareId?: string;
        status?: string;
        graceUntilMs?: number;
        expiresAtMs?: number;
      };
      const now = Date.now();
      const statusOk =
        licData.status === 'verified' ||
        (licData.status === 'provisional' &&
          (!licData.graceUntilMs || now <= licData.graceUntilMs));
      const notExpired = !licData.expiresAtMs || now <= licData.expiresAtMs;

      if (!statusOk || !notExpired) {
        setUnlockError(t.details.unlockInvalid);
        return;
      }

      let coversCurrentSoftware = licData.softwareId === item.id;
      if (!coversCurrentSoftware && item.licenseGroupId && licData.softwareId) {
        const sourceSnap = await getDoc(doc(db, 'software', licData.softwareId)).catch(() => null);
        if (sourceSnap?.exists()) {
          const sourceGroup = (sourceSnap.data() as { licenseGroupId?: string })?.licenseGroupId;
          if (sourceGroup && sourceGroup === item.licenseGroupId) {
            coversCurrentSoftware = true;
          }
        }
      }

      if (!coversCurrentSoftware) {
        setUnlockError(t.details.unlockInvalid);
        return;
      }

      setUnlockedByKey(true);
      setShowLicenseUnlockBox(false);
      await handleDirectDownload();
    } catch {
      setUnlockError(t.details.unlockInvalid);
    } finally {
      setUnlockChecking(false);
    }
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!item || checkoutSubmitting) return;

    const cleanName = customerName.trim();
    const cleanEmail = customerEmail.trim();
    const cleanPhone = senderPhone.trim();
    const cleanTrx = trxId.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');

    if (cleanName.length < 1 || cleanEmail.length < 3 || !cleanEmail.includes('@')) {
      setCheckoutError('Please enter a valid Name and Email / Gmail address.');
      return;
    }
    if (cleanPhone.length < 4) {
      setCheckoutError('Please enter your sender bKash or Nagad phone number.');
      return;
    }
    if (cleanTrx.length < 4) {
      setCheckoutError('Please enter a valid Transaction ID (TrxID).');
      return;
    }

    setCheckoutSubmitting(true);
    setCheckoutError(null);

    const nowMs = Date.now();
    try {
      // Authoritative server-side order creation: server independently fetches software price,
      // validates plan & coupon, checks anti-reuse TrxID, matches any arrived SMS, and writes
      // order/license atomically to Firestore. Client never sends amount/duration/maxDevices.
      const resp = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          softwareId: item.id,
          planId: selectedPlan?.id || undefined,
          couponCode: appliedCoupon?.code || undefined,
          paymentMethod,
          customerName: cleanName,
          customerEmail: cleanEmail,
          senderPhone: cleanPhone,
          trxId: cleanTrx,
        }),
      });

      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        message?: string;
        orderId?: string;
        licenseKey?: string;
        status?: 'verified' | 'provisional';
        mismatchReason?: string;
        planName?: string;
        originalAmount?: number;
        discountAmount?: number;
        amount?: number;
        couponCode?: string;
        currency?: 'BDT' | 'USD';
        graceUntilMs?: number;
      };

      if (!resp.ok || !data.ok || !data.orderId || !data.licenseKey) {
        if (
          data.error === 'coupon_invalid' ||
          data.error === 'coupon_expired' ||
          data.error === 'coupon_limit_reached' ||
          data.error === 'coupon_not_applicable'
        ) {
          setAppliedCoupon(null);
          setCouponError(data.message || t.details.couponInvalid);
        }
        setCheckoutError(data.message || 'Checkout failed. Please try again.');
        return;
      }

      setOrderResult({
        orderId: data.orderId,
        licenseKey: data.licenseKey,
        status: data.status === 'verified' ? 'verified' : 'provisional',
        mismatchReason: data.mismatchReason,
        planName: data.planName || selectedPlan?.name || 'Standard License',
        originalAmount: data.originalAmount,
        discountAmount: data.discountAmount,
        amount: typeof data.amount === 'number' ? data.amount : finalPrice,
        couponCode: data.couponCode,
        currency: data.currency === 'USD' ? 'USD' : currencyCode,
        graceUntilMs: data.graceUntilMs || nowMs,
      });

      if (pricingMode === 'paid_download' && !data.mismatchReason) {
        triggerFileDownload();
        setDownloadSuccess(true);
      }
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Checkout failed. Please try again.');
    } finally {
      setCheckoutSubmitting(false);
    }
  };

  const handleShare = async () => {
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: item?.name, url: shareUrl });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const scrollGallery = (dir: 'left' | 'right') => {
    if (!galleryRef.current) return;
    const offset = dir === 'left' ? -360 : 360;
    galleryRef.current.scrollBy({ left: offset, behavior: 'smooth' });
  };

  if (loading) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6 animate-pulse">
        <div className="h-4 w-32 bg-teal-900/15 dark:bg-teal-500/15 rounded" />
        <div className="h-56 rounded-2xl bg-[#f2faf8]/80 dark:bg-[#081a1f]/90 border border-teal-900/15 dark:border-teal-500/20" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 h-72 rounded-2xl bg-[#f2faf8]/80 dark:bg-[#081a1f]/90 border border-teal-900/15 dark:border-teal-500/20" />
          <div className="lg:col-span-4 h-72 rounded-2xl bg-[#f2faf8]/80 dark:bg-[#081a1f]/90 border border-teal-900/15 dark:border-teal-500/20" />
        </div>
      </main>
    );
  }

  if (notFound || !item) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#062326] dark:text-white">
          {t.details.notFoundTitle}
        </h1>
        <p className="text-sm text-[#244e52] dark:text-teal-100/70">
          {t.details.notFoundSubtitle}
        </p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#07262a] text-[#2ee6b8] dark:bg-[#10d9a0] dark:text-slate-950 text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" />
          {t.details.backToCatalog}
        </Link>
      </main>
    );
  }

  const guideStepItems: InstallGuideStepItem[] = parseInstallGuideStepItems(item);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-8">
      <Link
        to="/"
        className="inline-flex items-center gap-2 text-sm font-medium text-[#184549] hover:text-[#062326] dark:text-teal-200/80 dark:hover:text-[#2ee6b8] transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        {t.details.backToCatalog}
      </Link>

      {/* Store-Style Hero Banner */}
      <section className="rounded-2xl border border-teal-900/15 dark:border-teal-500/20 bg-gradient-to-br from-[#f2faf8]/95 via-[#e2f3ef]/95 to-[#cfeae3]/95 dark:from-[#081d22]/95 dark:via-[#061519]/95 dark:to-[#040e11]/95 backdrop-blur-xs p-4 sm:p-6 md:p-8 lg:p-10 shadow-sm">
        <div className="space-y-4">
          {/* Top Row: Compact App Icon on left + Title/Meta/Tagline beside it on ALL screens (clean mobile Play-Store layout) */}
          <div className="flex flex-row items-start gap-3.5 sm:gap-5 md:gap-6 text-left">
            {/* Compact App Icon */}
            <div className="w-[74px] h-[74px] sm:w-24 sm:h-24 rounded-2xl bg-[#dff0ec] dark:bg-[#0d262d] border border-teal-900/15 dark:border-teal-500/20 overflow-hidden shrink-0 flex items-center justify-center shadow-sm">
              {item.thumbnailUrl && !iconError ? (
                <img
                  src={item.thumbnailUrl}
                  alt={item.name}
                  loading="eager"
                  fetchPriority="high"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setIconError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Package className="w-9 h-9 sm:w-10 sm:h-10 text-teal-700/70 dark:text-teal-300/70 stroke-[1.5]" />
              )}
            </div>

            {/* App Title, Meta & Tagline */}
            <div className="flex-1 min-w-0 space-y-1 sm:space-y-1.5 pt-0.5">
              <h1 className="font-display text-xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#062326] dark:text-white leading-tight break-words">
                {item.name}
              </h1>

              <div className="flex flex-wrap items-center justify-start gap-x-1.5 gap-y-0.5 sm:gap-2 text-[11px] sm:text-xs font-mono text-[#2c595d] dark:text-teal-200/70">
                <span>{item.platform}</span>
                <span aria-hidden="true">·</span>
                <span>{item.fileType}</span>
                <span aria-hidden="true">·</span>
                <span>{item.version}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{item.fileSize}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {item.downloadsCount.toLocaleString()} {t.catalog.downloadsLabel}
                </span>
              </div>

              {item.tagline && (
                <p className="text-xs sm:text-sm md:text-base text-[#1c4448] dark:text-slate-300 max-w-2xl leading-relaxed pt-0.5 line-clamp-2 sm:line-clamp-none">
                  {item.tagline}
                </p>
              )}
            </div>
          </div>

          {/* Lower Hero Area (full-width on mobile, aligned with text column on desktop md+) */}
          <div className="space-y-3.5 md:pl-[120px]">

            {/* Other Platform Versions Switcher */}
            {linkedSoftwareItems.length > 0 && (
              <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 pt-0.5">
                <span className="text-xs font-medium text-[#2c595d] dark:text-teal-200/75">
                  {t.details.alsoAvailableOn}
                </span>
                {linkedSoftwareItems.map((rel) => (
                  <Link
                    key={rel.id}
                    to={`/software/${rel.id}`}
                    title={`${rel.name} (${rel.platform} · ${rel.fileType})`}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-teal-900/15 dark:border-teal-500/25 bg-white/85 hover:bg-white dark:bg-[#0b2329] dark:hover:bg-[#11333c] text-[#062326] dark:text-teal-100 text-xs font-semibold transition-all hover:-translate-y-0.5 shadow-2xs"
                  >
                    <PlatformIcon
                      platform={rel.platform}
                      className="w-3.5 h-3.5 text-[#0d9488] dark:text-[#2ee6b8] shrink-0"
                    />
                    <span>{rel.platform}</span>
                    <span className="font-mono text-[10px] opacity-65">{rel.fileType}</span>
                  </Link>
                ))}
                {item.licenseGroupId && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0d9488] dark:text-[#2ee6b8] bg-teal-500/10 dark:bg-[#10d9a0]/10 px-2.5 py-1 rounded-lg">
                    <KeyRound className="w-3 h-3 shrink-0" />
                    <span>{t.details.sharedLicenseNote}</span>
                  </span>
                )}
              </div>
            )}

            {/* Primary CTA Row: Mobile = [Download + Share] on row 1, [Buy License] full-width on row 2; Desktop = single row */}
            <div className="flex flex-wrap items-center justify-start gap-2.5 sm:gap-3 pt-0.5">
              {pricingMode === 'free' && (
                <button
                  type="button"
                  onClick={handleDirectDownload}
                  disabled={downloading}
                  className="order-1 flex-1 md:flex-none h-11 px-5 sm:px-7 rounded-xl bg-[#0d9488] hover:bg-[#0f766e] text-white dark:bg-[#10d9a0] dark:hover:bg-[#0ec28f] dark:text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer md:min-w-[200px]"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {downloading
                      ? t.details.downloading
                      : `${t.details.directDownload} (${t.catalog.freeLabel})`}
                  </span>
                </button>
              )}

              {pricingMode === 'paid_download' && finalPrice > 0 && unlockedByKey && (
                <button
                  type="button"
                  onClick={handleDirectDownload}
                  disabled={downloading}
                  className="order-1 flex-1 md:flex-none h-11 px-5 sm:px-7 rounded-xl bg-[#0d9488] hover:bg-[#0f766e] text-white dark:bg-[#10d9a0] dark:hover:bg-[#0ec28f] dark:text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer md:min-w-[200px]"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {downloading ? t.details.downloading : t.details.directDownload}
                  </span>
                </button>
              )}

              {pricingMode === 'paid_download' && finalPrice > 0 && !unlockedByKey && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      item.plans && item.plans.length > 1
                        ? setShowPlansModal(true)
                        : openCheckoutModal()
                    }
                    className="order-1 flex-1 md:flex-none h-11 px-5 sm:px-7 rounded-xl bg-[#0d9488] hover:bg-[#0f766e] text-white dark:bg-[#10d9a0] dark:hover:bg-[#0ec28f] dark:text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer md:min-w-[210px]"
                  >
                    <CreditCard className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      {t.details.buyAndDownload} ({currencySymbol}{finalPrice})
                    </span>
                  </button>
                  {item.licenseGroupId && (
                    <button
                      type="button"
                      onClick={() => setShowLicenseUnlockBox((prev) => !prev)}
                      className="order-3 md:order-2 w-full md:w-auto h-11 px-4 rounded-xl border border-teal-800/25 dark:border-[#10d9a0]/35 bg-[#e6f5f1] hover:bg-[#d5ede7] dark:bg-[#0b2a30] dark:hover:bg-[#103840] text-[#073337] dark:text-[#2ee6b8] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.details.unlockWithLicenseBtn}</span>
                    </button>
                  )}
                </>
              )}

              {pricingMode === 'paid_download' && finalPrice <= 0 && (
                <button
                  type="button"
                  onClick={handleDirectDownload}
                  disabled={downloading}
                  className="order-1 flex-1 md:flex-none h-11 px-5 sm:px-7 rounded-xl bg-[#0d9488] hover:bg-[#0f766e] text-white dark:bg-[#10d9a0] dark:hover:bg-[#0ec28f] dark:text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer md:min-w-[200px]"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {downloading
                      ? t.details.downloading
                      : `${t.details.directDownload} (${t.catalog.freeLabel})`}
                  </span>
                </button>
              )}

              {pricingMode === 'freemium_license' && (
                <>
                  <button
                    type="button"
                    onClick={handleDirectDownload}
                    disabled={downloading}
                    className="order-1 flex-1 md:flex-none h-11 px-4 sm:px-6 rounded-xl bg-[#0d9488] hover:bg-[#0f766e] text-white dark:bg-[#10d9a0] dark:hover:bg-[#0ec28f] dark:text-slate-950 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      {downloading ? t.details.downloading : t.details.downloadFreeVersion}
                    </span>
                  </button>

                  {basePrice > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        item.plans && item.plans.length > 1
                          ? setShowPlansModal(true)
                          : openCheckoutModal()
                      }
                      className="order-3 md:order-2 w-full md:w-auto h-11 px-5 sm:px-6 rounded-xl border border-teal-800/30 dark:border-[#10d9a0]/45 bg-[#07262a] hover:bg-[#0b3338] text-[#2ee6b8] dark:bg-[#0c2d33] dark:hover:bg-[#103b42] dark:text-[#2ee6b8] font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4 shrink-0" />
                      <span className="truncate">
                        {t.details.buyLicense} ({currencySymbol}{finalPrice})
                      </span>
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={handleShare}
                aria-label="Share"
                className="order-2 md:order-3 shrink-0 h-11 px-3.5 rounded-xl border border-teal-900/15 dark:border-teal-500/25 bg-[#f7fcfa] dark:bg-[#0b2329] text-[#062326] dark:text-teal-100 hover:bg-white dark:hover:bg-[#0f2e36] transition-colors inline-flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                {copiedShare && <span>Copied</span>}
              </button>
            </div>

            {downloadSuccess && (
              <div className="inline-flex flex-col items-start gap-2 text-xs text-teal-800 dark:text-[#2ee6b8] bg-teal-500/15 dark:bg-[#10d9a0]/15 border border-teal-700/20 dark:border-[#10d9a0]/30 px-3 py-2 rounded-lg">
                <div className="inline-flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{t.details.downloadStarted}</span>
                </div>
                {issuedFreePasskey && (
                  <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-teal-700/15 dark:border-[#10d9a0]/20 w-full">
                    <span className="text-[11px] font-medium text-[#062326] dark:text-teal-100">
                      {language === 'bn'
                        ? 'রিভিউ পাসকি:'
                        : language === 'hi'
                        ? 'रिव्यू पासकी:'
                        : 'Review Passkey:'}
                    </span>
                    <code className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-white/80 dark:bg-[#061519] text-[#062326] dark:text-[#2ee6b8] select-all">
                      {issuedFreePasskey}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(issuedFreePasskey);
                        setCopiedPasskey(true);
                        setTimeout(() => setCopiedPasskey(false), 1800);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-teal-700 hover:bg-teal-800 text-white text-[10px] font-semibold cursor-pointer"
                    >
                      {copiedPasskey ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedPasskey ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setReviewTriggerCount((c) => c + 1)}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-[#07262a] hover:bg-[#0c3a40] dark:bg-[#10d9a0] dark:hover:bg-[#2ee6b8] text-[#2ee6b8] dark:text-slate-950 text-[10px] font-bold cursor-pointer transition-colors"
                    >
                      <Star className="w-3 h-3 fill-current" />
                      <span>
                        {language === 'bn'
                          ? 'রিভিউ দিন'
                          : language === 'hi'
                          ? 'रिव्यू दें'
                          : 'Write Review'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Collapsible Shared-License Unlock Input */}
            {(showLicenseUnlockBox || unlockedByKey) && pricingMode === 'paid_download' && (
              <div className="max-w-md mx-auto md:mx-0 pt-2">
                {unlockedByKey ? (
                  <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-600/30 text-xs font-semibold text-emerald-900 dark:text-emerald-300">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{t.details.unlockSuccess}</span>
                  </div>
                ) : (
                  <form onSubmit={handleUnlockWithLicenseKey} className="flex gap-2">
                    <input
                      type="text"
                      value={unlockKeyInput}
                      onChange={(e) => setUnlockKeyInput(e.target.value.toUpperCase())}
                      placeholder={t.details.unlockKeyPlaceholder}
                      className="flex-1 h-10 px-3 rounded-xl border border-teal-900/20 dark:border-teal-500/25 bg-white/90 dark:bg-[#07181c] font-mono text-xs text-[#062326] dark:text-white placeholder:text-[#4e777b] dark:placeholder:text-teal-200/45 focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                    <button
                      type="submit"
                      disabled={unlockChecking || !unlockKeyInput.trim()}
                      className="h-10 px-4 rounded-xl border border-teal-900/20 dark:border-teal-500/25 bg-[#07262a] text-[#2ee6b8] dark:bg-[#10d9a0] dark:text-slate-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
                    >
                      {t.details.unlockVerifyBtn}
                    </button>
                  </form>
                )}
                {unlockError && (
                  <p className="text-xs text-red-700 dark:text-red-400 mt-1.5 text-left">
                    {unlockError}
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-4 gap-y-1 text-xs text-[#2c595d] dark:text-teal-200/70">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#0d9488] dark:text-[#2ee6b8] shrink-0" />
                <span>{t.details.zeroSpamNote}</span>
              </span>
              {(pricingMode !== 'free' || item.generateLicenseKey) && (
                <Link
                  to="/license"
                  className="inline-flex items-center gap-1 font-semibold text-[#0d9488] dark:text-[#2ee6b8] hover:underline"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>{t.details.checkLicenseStatus}</span>
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Quick-Jump Section Navigation & License/Checkout Bar */}
      <nav
        aria-label="Software sections quick navigation"
        className="rounded-2xl border border-teal-900/15 dark:border-teal-500/20 bg-[#f2faf8]/92 dark:bg-[#081a1f]/92 backdrop-blur-xs p-2.5 sm:p-3 shadow-xs"
      >
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {galleryImages.length > 0 && (
            <button
              type="button"
              onClick={() => scrollToSection('section-screenshots')}
              className="order-1 h-8 sm:h-9 px-2.5 sm:px-3.5 rounded-xl border border-teal-900/15 dark:border-teal-500/20 bg-white/80 hover:bg-white dark:bg-[#0c2329] dark:hover:bg-[#103038] text-[#062326] dark:text-teal-100 text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ImageIcon className="w-3.5 h-3.5 text-[#0d9488] dark:text-[#2ee6b8] shrink-0" />
              <span>{t.details.quickNavScreenshots}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => scrollToSection('section-description')}
            className="order-2 h-8 sm:h-9 px-2.5 sm:px-3.5 rounded-xl border border-teal-900/15 dark:border-teal-500/20 bg-white/80 hover:bg-white dark:bg-[#0c2329] dark:hover:bg-[#103038] text-[#062326] dark:text-teal-100 text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 text-[#0d9488] dark:text-[#2ee6b8] shrink-0" />
            <span>{t.details.quickNavDescription}</span>
          </button>

          {guideStepItems.length > 0 && (
            <button
              type="button"
              onClick={() => scrollToSection('section-install-guide')}
              className="order-3 h-8 sm:h-9 px-2.5 sm:px-3.5 rounded-xl border border-teal-900/15 dark:border-teal-500/20 bg-white/80 hover:bg-white dark:bg-[#0c2329] dark:hover:bg-[#103038] text-[#062326] dark:text-teal-100 text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ListChecks className="w-3.5 h-3.5 text-[#0d9488] dark:text-[#2ee6b8] shrink-0" />
              <span>{t.details.quickNavInstallGuide}</span>
            </button>
          )}

          {validGuideVideos.length > 0 && (
            <button
              type="button"
              onClick={() => scrollToSection('section-video-guides')}
              className="order-5 md:order-4 h-8 sm:h-9 px-2.5 sm:px-3.5 rounded-xl border border-teal-900/15 dark:border-teal-500/20 bg-white/80 hover:bg-white dark:bg-[#0c2329] dark:hover:bg-[#103038] text-[#062326] dark:text-teal-100 text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Video className="w-3.5 h-3.5 text-[#0d9488] dark:text-[#2ee6b8] shrink-0" />
              <span>{t.details.quickNavVideoGuide}</span>
              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-teal-500/15 text-[#0d9488] dark:bg-[#10d9a0]/20 dark:text-[#2ee6b8] tabular-nums">
                {validGuideVideos.length}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => scrollToSection('section-reviews')}
            className="order-4 md:order-5 h-8 sm:h-9 px-2.5 sm:px-3.5 rounded-xl border border-teal-900/15 dark:border-teal-500/20 bg-white/80 hover:bg-white dark:bg-[#0c2329] dark:hover:bg-[#103038] text-[#062326] dark:text-teal-100 text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400 shrink-0" />
            <span>
              {language === 'bn' ? 'রিভিউ' : language === 'hi' ? 'रिव्यू' : 'Reviews'}
            </span>
            {reviewStats.ratingCount > 0 && (
              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:bg-amber-400/20 dark:text-amber-300 tabular-nums">
                {reviewStats.ratingAvg.toFixed(1)}/5 ({reviewStats.ratingCount})
              </span>
            )}
          </button>

          {pricingMode !== 'free' &&
            ((item.plans && item.plans.length > 0) || item.price > 0) && (
              <button
                type="button"
                onClick={() => setShowPlansModal(true)}
                className="order-6 md:ml-auto h-8 sm:h-9 px-2.5 sm:px-3.5 rounded-xl border border-teal-800/25 dark:border-[#10d9a0]/35 bg-white/85 hover:bg-white dark:bg-[#0c2329] dark:hover:bg-[#103038] text-[#062326] dark:text-teal-100 text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#0d9488] dark:text-[#2ee6b8] shrink-0" />
                <span>{t.details.quickNavPlans}</span>
                {item.plans && item.plans.length > 0 && (
                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-teal-500/15 text-[#0d9488] dark:bg-[#10d9a0]/20 dark:text-[#2ee6b8] tabular-nums">
                    {item.plans.length}
                  </span>
                )}
              </button>
            )}

          {/* Clean mobile row break so License Status + Checkout sit together on the bottom row */}
          <div className="order-7 w-full h-0 -my-0.5 md:hidden" aria-hidden="true" />

          {pricingMode !== 'free' && finalPrice > 0 ? (
            <button
              type="button"
              onClick={() =>
                item.plans && item.plans.length > 1
                  ? setShowPlansModal(true)
                  : openCheckoutModal()
              }
              className={`order-9 md:order-7 flex-1 md:flex-none h-9 px-3 sm:px-4 rounded-xl bg-[#0d9488] hover:bg-[#0f766e] text-white dark:bg-[#10d9a0] dark:hover:bg-[#0ec28f] dark:text-slate-950 text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                !((item.plans && item.plans.length > 0) || item.price > 0)
                  ? 'md:ml-auto'
                  : ''
              }`}
            >
              <CreditCard className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {t.details.quickNavCheckout} ({currencySymbol}{finalPrice})
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleDirectDownload}
              disabled={downloading}
              className="order-9 md:order-7 md:ml-auto flex-1 md:flex-none h-9 px-3 sm:px-4 rounded-xl bg-[#0d9488] hover:bg-[#0f766e] text-white dark:bg-[#10d9a0] dark:hover:bg-[#0ec28f] dark:text-slate-950 text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {t.details.quickNavDownload} ({t.catalog.freeLabel})
              </span>
            </button>
          )}

          {(pricingMode !== 'free' || item.generateLicenseKey) && (
            <Link
              to="/license"
              className="order-8 h-9 px-2.5 sm:px-3.5 rounded-xl border border-teal-800/25 dark:border-[#10d9a0]/35 bg-[#e6f5f1] hover:bg-[#d5ede7] dark:bg-[#0b2a30] dark:hover:bg-[#103840] text-[#073337] dark:text-[#2ee6b8] text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1 sm:gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <KeyRound className="w-3.5 h-3.5 shrink-0" />
              <span>{t.details.checkLicenseStatus}</span>
            </Link>
          )}
        </div>
      </nav>

      {/* Main 2-Column Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Left Column: Screenshots, Description, Specs & Install Guide */}
        <div className="lg:col-span-8 space-y-6">
          {/* Screenshots Carousel Card */}
          {galleryImages.length > 0 && (
            <section
              id="section-screenshots"
              className="scroll-mt-24 rounded-2xl border border-teal-900/15 dark:border-teal-500/20 bg-[#f2faf8]/92 dark:bg-[#081a1f]/92 backdrop-blur-xs p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base sm:text-lg font-bold text-[#062326] dark:text-white">
                  {t.details.screenshotsTitle}
                </h2>
                {galleryImages.length > 1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => scrollGallery('left')}
                      aria-label="Scroll screenshots left"
                      className="h-8 w-8 rounded-lg border border-teal-900/15 dark:border-teal-500/25 flex items-center justify-center text-[#184549] dark:text-teal-200 hover:bg-teal-900/5 dark:hover:bg-[#0d272e] cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollGallery('right')}
                      aria-label="Scroll screenshots right"
                      className="h-8 w-8 rounded-lg border border-teal-900/15 dark:border-teal-500/25 flex items-center justify-center text-[#184549] dark:text-teal-200 hover:bg-teal-900/5 dark:hover:bg-[#0d272e] cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              <div
                ref={galleryRef}
                className="flex gap-3 sm:gap-4 overflow-x-auto pb-2 snap-x snap-mandatory"
              >
                {galleryImages.map((src, idx) => (
                  <button
                    key={`${src}-${idx}`}
                    type="button"
                    onClick={() => setLightboxIndex(idx)}
                    className="group relative shrink-0 w-[80%] sm:w-[320px] md:w-[360px] aspect-video rounded-xl overflow-hidden border border-teal-900/15 dark:border-teal-500/20 bg-[#dff0ec] dark:bg-[#051114] snap-start cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
                  >
                    <SmartImage
                      src={src}
                      alt={`${item.name} screenshot ${idx + 1}`}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                    <span className="absolute bottom-2.5 right-2.5 h-7 w-7 rounded-lg bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <Maximize2 className="w-3.5 h-3.5" />
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Description & Technical Specs */}
          <section
            id="section-description"
            className="scroll-mt-24 rounded-2xl border border-teal-900/15 dark:border-teal-500/20 bg-[#f2faf8]/92 dark:bg-[#081a1f]/92 backdrop-blur-xs p-5 sm:p-6 space-y-6"
          >
            <div className="space-y-3">
              <h2 className="font-display text-base sm:text-lg font-bold text-[#062326] dark:text-white">
                {t.details.descriptionTitle}
              </h2>
              <p className="text-sm sm:text-[15px] text-[#1e4347] dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {item.description}
              </p>
            </div>

            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5 border-t border-teal-900/10 dark:border-teal-500/15 text-sm">
              <div className="space-y-1">
                <dt className="flex items-center gap-1.5 text-xs text-[#2c595d] dark:text-teal-200/70">
                  <HardDrive className="w-3.5 h-3.5" />
                  {t.details.fileSize}
                </dt>
                <dd className="font-mono font-medium text-[#062326] dark:text-white tabular-nums">
                  {item.fileSize}
                </dd>
              </div>

              <div className="space-y-1">
                <dt className="flex items-center gap-1.5 text-xs text-[#2c595d] dark:text-teal-200/70">
                  <Laptop className="w-3.5 h-3.5" />
                  {t.details.platform}
                </dt>
                <dd className="font-medium text-[#062326] dark:text-white">
                  {item.platform} ({item.fileType})
                </dd>
              </div>

              <div className="space-y-1">
                <dt className="flex items-center gap-1.5 text-xs text-[#2c595d] dark:text-teal-200/70">
                  <Calendar className="w-3.5 h-3.5" />
                  {t.details.lastUpdated}
                </dt>
                <dd className="font-mono text-[#062326] dark:text-white tabular-nums">
                  {formattedDate}
                </dd>
              </div>

              <div className="space-y-1">
                <dt className="flex items-center gap-1.5 text-xs text-[#2c595d] dark:text-teal-200/70">
                  <Download className="w-3.5 h-3.5" />
                  {t.details.totalDownloads}
                </dt>
                <dd className="font-mono font-semibold text-[#062326] dark:text-white tabular-nums">
                  {item.downloadsCount.toLocaleString()}
                </dd>
              </div>
            </dl>
          </section>

          {/* Installation Guide */}
          {guideStepItems.length > 0 && (
          <section
            id="section-install-guide"
            className="scroll-mt-24 rounded-2xl border border-teal-900/15 dark:border-teal-500/20 bg-[#f2faf8]/92 dark:bg-[#081a1f]/92 backdrop-blur-xs p-5 sm:p-6 space-y-4"
          >
            <h2 className="font-display text-base sm:text-lg font-bold text-[#062326] dark:text-white">
              {t.details.installGuideTitle}
            </h2>
            <ol className="space-y-4">
              {guideStepItems.map((step, idx) => {
                const cleanText = step.text.replace(/^\d+\.\s*/, '');
                const showImage =
                  step.mediaType === 'image' && isSafeInstallGuideImageUrl(step.imageUrl);
                const videoId =
                  step.mediaType === 'video' ? extractYouTubeVideoId(step.videoEmbed || '') : null;
                const videoEmbedUrl = videoId
                  ? toSafeYouTubeEmbedUrl(step.videoEmbed || '') || ''
                  : '';
                const showVideo = Boolean(videoId && videoEmbedUrl);

                return (
                  <li
                    key={step.id || idx}
                    className="flex items-start gap-3 text-sm text-[#1e4347] dark:text-slate-300 leading-relaxed"
                  >
                    <span className="font-mono text-xs font-semibold w-6 h-6 rounded-md bg-[#d6ede7] dark:bg-[#0f2c33] text-[#062326] dark:text-[#2ee6b8] flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1 space-y-3">
                      {cleanText.trim().length > 0 && (
                        <span className="whitespace-pre-line block">{cleanText}</span>
                      )}

                      {showImage && step.imageUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setStepImagePreview({
                              src: step.imageUrl!,
                              alt: `${item.name} - Step ${idx + 1}`,
                            })
                          }
                          className="block w-full max-w-2xl rounded-xl overflow-hidden border border-teal-900/15 dark:border-teal-500/20 bg-white/80 dark:bg-[#061519]/85 hover:border-[#0d9488]/60 dark:hover:border-[#2ee6b8]/50 transition-colors cursor-zoom-in text-left"
                        >
                          <SmartImage
                            src={step.imageUrl}
                            alt={`${item.name} - Step ${idx + 1}`}
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full max-h-[460px] object-contain block"
                          />
                        </button>
                      )}

                      {showVideo && videoId && (
                        <div className="max-w-2xl">
                          <LiteYouTubeEmbed
                            videoId={videoId}
                            embedUrl={videoEmbedUrl}
                            title={`${item.name} - Step ${idx + 1}`}
                          />
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
          )}

          {/* Sequential Software Video Guides */}
          {validGuideVideos.length > 0 && (
            <section
              id="section-video-guides"
              className="scroll-mt-24 rounded-2xl border border-teal-900/15 dark:border-teal-500/20 bg-[#f2faf8]/92 dark:bg-[#081a1f]/92 backdrop-blur-xs p-5 sm:p-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base sm:text-lg font-bold text-[#062326] dark:text-white flex items-center gap-2">
                    <Video className="w-5 h-5 text-[#0d9488] dark:text-[#2ee6b8]" />
                    {t.details.videoGuidesTitle}
                  </h2>
                  <p className="text-xs text-[#2c595d] dark:text-teal-200/70 mt-0.5">
                    {t.details.videoGuidesSubtitle}
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold px-2.5 py-1 rounded-lg bg-[#d6ede7] dark:bg-[#0f2c33] text-[#062326] dark:text-[#2ee6b8] tabular-nums">
                  {validGuideVideos.length} {t.details.videoStepPrefix}
                </span>
              </div>

              <div className="space-y-6">
                {validGuideVideos.map((vid, idx) => (
                  <article
                    key={vid.id || `${vid.embedUrl}-${idx}`}
                    className="rounded-xl border border-teal-900/15 dark:border-teal-500/20 bg-white/75 dark:bg-[#061519]/80 p-4 sm:p-5 space-y-3"
                  >
                    <div className="flex items-start gap-3">
                      <span className="font-mono text-xs font-bold w-7 h-7 rounded-lg bg-[#0d9488] text-white dark:bg-[#10d9a0] dark:text-slate-950 flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <h3 className="font-display text-sm sm:text-base font-bold text-[#062326] dark:text-white leading-snug">
                          {t.details.videoStepPrefix} {idx + 1}: {vid.title}
                        </h3>
                        {vid.description && (
                          <p className="text-xs text-[#2c595d] dark:text-teal-200/75 leading-relaxed">
                            {vid.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <LiteYouTubeEmbed
                      videoId={vid.videoId}
                      embedUrl={vid.embedUrl}
                      title={vid.title}
                    />
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Right Sidebar: Discover More */}
        <aside className="lg:col-span-4 rounded-2xl border border-teal-900/15 dark:border-teal-500/20 bg-[#f2faf8]/92 dark:bg-[#081a1f]/92 backdrop-blur-xs p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#062326] dark:text-white">
              Discover more
            </h2>
            <Link
              to="/"
              className="text-xs font-semibold text-[#0d9488] dark:text-[#2ee6b8] hover:underline"
            >
              {t.nav.catalog}
            </Link>
          </div>

          {relatedItems.length === 0 ? (
            <p className="text-xs text-[#2c595d] dark:text-teal-200/70">
              {t.catalog.emptyTitle}
            </p>
          ) : (
            <div className="divide-y divide-teal-900/10 dark:divide-teal-500/15">
              {relatedItems.map((rel) => (
                <Link
                  key={rel.id}
                  to={`/software/${rel.id}`}
                  className="py-3 first:pt-1 last:pb-1 flex items-center gap-3 group"
                >
                  <div className="w-11 h-11 rounded-xl bg-[#dff0ec] dark:bg-[#0d262d] border border-teal-900/10 dark:border-teal-500/20 overflow-hidden shrink-0 flex items-center justify-center">
                    {rel.thumbnailUrl ? (
                      <SmartImage
                        src={rel.thumbnailUrl}
                        alt={rel.name}
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Package className="w-5 h-5 text-teal-700/70 dark:text-teal-300/70" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#062326] dark:text-white truncate group-hover:text-[#0d9488] dark:group-hover:text-[#2ee6b8] transition-colors">
                      {rel.name}
                    </p>
                    <p className="text-[11px] font-mono text-[#2c595d] dark:text-teal-200/70 truncate">
                      {rel.platform} · {rel.fileType}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-md bg-[#d6ede7] dark:bg-[#10d9a0]/15 text-[#062326] dark:text-[#2ee6b8] shrink-0 tabular-nums">
                    {rel.price > 0 ? `${rel.currency === 'BDT' ? '৳' : '$'}${rel.price}` : t.catalog.freeLabel}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </aside>
      </div>

      {/* Customer Reviews (placed at the very bottom below Screenshots, Description, Install Guide & Video Guides) */}
      <SoftwareReviewsSection
        softwareId={item.id}
        softwareName={item.name}
        pricingMode={pricingMode}
        prefillPasskey={issuedFreePasskey || navReviewState?.prefillReviewKey || ''}
        autoOpenForm={Boolean(navReviewState?.openReviewForm)}
        openTrigger={reviewTriggerCount}
        onStatsChange={setReviewStats}
      />

      {/* Professional Subscription Plans Modal (opened from quick-nav Plans button or multi-plan Buy buttons) */}
      {showPlansModal && pricingMode !== 'free' && (() => {
        const displayPlans: SubscriptionPlan[] =
          item.plans && item.plans.length > 0
            ? item.plans
            : item.price > 0
            ? [
                {
                  id: 'standard',
                  name: 'Standard License',
                  durationDays: 365,
                  price: Number(item.price),
                },
              ]
            : [];
        return (
          <div
            className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 overflow-y-auto"
            onClick={() => setShowPlansModal(false)}
          >
            <div
              className={`w-full rounded-2xl border border-teal-900/20 dark:border-teal-500/25 bg-[#f7fcfa] dark:bg-[#07181c] shadow-2xl overflow-hidden my-4 ${
                displayPlans.length >= 3
                  ? 'max-w-4xl'
                  : displayPlans.length === 2
                  ? 'max-w-2xl'
                  : 'max-w-md'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 px-5 sm:px-6 py-4 border-b border-teal-900/15 dark:border-teal-500/20 bg-[#e8f5f1] dark:bg-[#0a2228]">
                <div className="space-y-0.5 min-w-0">
                  <h2 className="font-display text-lg font-bold text-[#062326] dark:text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#0d9488] dark:text-[#2ee6b8] shrink-0" />
                    <span>{t.details.plansTitle}</span>
                  </h2>
                  <p className="text-xs text-[#2c595d] dark:text-teal-200/75">
                    {item.name} · {t.details.plansSubtitle}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {item.maxDevices ? (
                    <span className="hidden sm:inline-flex text-[11px] font-mono font-semibold text-[#184549] dark:text-teal-200/80 bg-[#dff0ec] dark:bg-[#0d262d] px-2.5 py-1 rounded-lg">
                      Up to {item.maxDevices} device{item.maxDevices > 1 ? 's' : ''}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setShowPlansModal(false)}
                    aria-label="Close plans dialog"
                    className="h-8 w-8 rounded-lg border border-teal-900/15 dark:border-teal-500/25 flex items-center justify-center text-[#184549] dark:text-teal-200 hover:bg-teal-900/5 dark:hover:bg-[#0d272e] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="p-5 sm:p-6 pt-7 sm:pt-8">
                <div
                  className={`grid grid-cols-1 gap-x-4 gap-y-6 ${
                    displayPlans.length === 2
                      ? 'sm:grid-cols-2'
                      : displayPlans.length >= 3
                      ? 'sm:grid-cols-2 lg:grid-cols-3'
                      : ''
                  }`}
                >
                  {displayPlans.map((plan) => {
                    const isSelected = selectedPlan?.id === plan.id;
                    const highlightMeta = getPlanHighlightMeta(plan.highlightTag);
                    const showStrikePrice = hasCompareAtPrice(plan);
                    const featureLines = (plan.description || '')
                      .split('\n')
                      .map((line) => line.replace(/^[-•*✓✔]\s*/, '').trim())
                      .filter(Boolean);
                    return (
                      <div
                        key={plan.id}
                        className={`relative rounded-2xl border-2 p-5 flex flex-col justify-between gap-4 transition-all ${
                          isSelected
                            ? `${highlightMeta ? highlightMeta.borderClass : 'border-[#0d9488] dark:border-[#10d9a0]'} bg-white dark:bg-[#0c262d] shadow-md shadow-teal-950/10`
                            : highlightMeta
                            ? `${highlightMeta.borderClass} bg-white/95 dark:bg-[#091f24]`
                            : 'border-teal-900/15 dark:border-teal-500/20 bg-white/80 dark:bg-[#061519]/80 hover:border-teal-700/40'
                        }`}
                      >
                        {highlightMeta && (
                          <span
                            className={`absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap px-3 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${highlightMeta.ribbonClass}`}
                          >
                            {highlightMeta.labels[language]}
                          </span>
                        )}

                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="font-display text-base font-bold text-[#062326] dark:text-white tracking-tight">
                                {plan.name}
                              </h3>
                              <p className="font-mono text-xs text-[#2c595d] dark:text-teal-200/70 mt-0.5">
                                {plan.durationDays > 0
                                  ? `${plan.durationDays} ${t.details.daysLabel}`
                                  : t.details.lifetimeLabel}
                              </p>
                            </div>
                            {(() => {
                              const badgeInfo = getPlanBadgeText(plan, language);
                              if (!badgeInfo) return null;
                              return (
                                <span
                                  className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-md shrink-0 ${
                                    badgeInfo.isAutoDiscount
                                      ? 'bg-emerald-500/15 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                                      : 'bg-teal-500/15 text-teal-800 dark:bg-[#10d9a0]/20 dark:text-[#2ee6b8]'
                                  }`}
                                >
                                  {badgeInfo.text}
                                </span>
                              );
                            })()}
                          </div>

                          <div className="pt-2 border-t border-teal-900/10 dark:border-teal-500/15 flex items-baseline gap-2 flex-wrap">
                            <p className="font-mono text-3xl font-extrabold text-[#062326] dark:text-[#2ee6b8] tabular-nums">
                              {currencySymbol}{plan.price}
                            </p>
                            {showStrikePrice && (
                              <span className="font-mono text-sm sm:text-base font-semibold text-slate-400 dark:text-teal-200/45 line-through tabular-nums">
                                {currencySymbol}{plan.compareAtPrice}
                              </span>
                            )}
                          </div>

                          {featureLines.length > 0 && (
                            <ul className="space-y-2 pt-1">
                              {featureLines.map((feat, fIdx) => (
                                <li
                                  key={`${plan.id}-f-${fIdx}`}
                                  className="flex items-start gap-2 text-xs text-[#1e4347] dark:text-slate-200 leading-relaxed"
                                >
                                  <Check className="w-3.5 h-3.5 text-[#0d9488] dark:text-[#2ee6b8] shrink-0 mt-0.5 stroke-[2.5]" />
                                  <span>{feat}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => openCheckoutModal(plan.id)}
                          className="w-full h-10 rounded-xl bg-[#0d9488] hover:bg-[#0f766e] text-white dark:bg-[#10d9a0] dark:hover:bg-[#0ec28f] dark:text-slate-950 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>
                            {pricingMode === 'paid_download'
                              ? t.details.buyAndDownload
                              : t.details.buyLicense}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* bKash / Nagad Checkout & Instant License Modal */}
      {showCheckoutModal && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 overflow-y-auto"
          onClick={() => setShowCheckoutModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-teal-900/20 dark:border-teal-500/25 bg-[#f7fcfa] dark:bg-[#07181c] shadow-2xl overflow-hidden my-4"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-teal-900/15 dark:border-teal-500/20 bg-[#e8f5f1] dark:bg-[#0a2228]">
              <div>
                <h2 className="font-display text-lg font-bold text-[#062326] dark:text-white">
                  {orderResult ? t.details.orderSuccessTitle : t.details.checkoutTitle}
                </h2>
                <p className="text-xs text-[#2c595d] dark:text-teal-200/70 mt-0.5">
                  {item.name}
                  {selectedPlan
                    ? ` · ${selectedPlan.name}${selectedPlan.durationDays ? ` (${selectedPlan.durationDays} Days)` : ''}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCheckoutModal(false)}
                className="p-2 rounded-lg text-[#2c595d] dark:text-teal-200/70 hover:bg-teal-900/10 dark:hover:bg-teal-500/15 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {orderResult ? (
              <div className="p-6 space-y-5">
                <div
                  className={`rounded-xl border p-4 flex items-start gap-3 ${
                    orderResult.status === 'verified'
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
                      : orderResult.mismatchReason
                      ? 'border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200'
                      : 'border-teal-600/30 bg-teal-500/10 text-[#062326] dark:text-teal-100'
                  }`}
                >
                  {orderResult.status === 'verified' ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <Clock className="w-5 h-5 text-[#0d9488] dark:text-[#2ee6b8] shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1 text-xs">
                    <p className="font-bold text-sm">
                      {orderResult.status === 'verified'
                        ? t.details.orderVerifiedBadge
                        : orderResult.mismatchReason
                        ? 'Verification Failed — Review Required'
                        : t.details.orderProvisionalBadge}
                    </p>
                    <p className="opacity-90">
                      {orderResult.mismatchReason || t.details.graceNote}
                    </p>
                  </div>
                </div>

                {/* License Key Box */}
                <div className="rounded-xl border border-teal-900/20 dark:border-teal-500/25 bg-white dark:bg-[#051114] p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs text-[#2c595d] dark:text-teal-200/70">
                    <span className="font-semibold flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-[#0d9488] dark:text-[#2ee6b8]" />
                      {t.details.licenseKeyLabel}
                    </span>
                    <span className="font-mono">{orderResult.planName}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 bg-[#eef8f5] dark:bg-[#0b2329] rounded-lg px-3 py-2.5 border border-teal-900/10 dark:border-teal-500/20">
                    <code className="font-mono text-base sm:text-lg font-bold tracking-wider text-[#062326] dark:text-[#2ee6b8] select-all">
                      {orderResult.licenseKey}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(orderResult.licenseKey);
                        setCopiedKey(true);
                        setTimeout(() => setCopiedKey(false), 2000);
                      }}
                      className="px-2.5 py-1.5 rounded-md bg-[#0d9488] text-white dark:bg-[#10d9a0] dark:text-slate-950 text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      {copiedKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey ? t.details.copied : 'Copy'}</span>
                    </button>
                  </div>
                  <p className="text-[11px] font-mono text-[#2c595d] dark:text-teal-200/60">
                    Order ID: {orderResult.orderId} ·{' '}
                    {orderResult.currency === 'BDT' ? '৳' : '$'}
                    {orderResult.amount}
                    {orderResult.discountAmount && orderResult.discountAmount > 0 && orderResult.originalAmount
                      ? ` (${orderResult.currency === 'BDT' ? '৳' : '$'}${orderResult.originalAmount} − ${orderResult.currency === 'BDT' ? '৳' : '$'}${orderResult.discountAmount}${orderResult.couponCode ? ` · ${orderResult.couponCode}` : ''})`
                      : ''}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  {!orderResult.mismatchReason && (
                    <button
                      type="button"
                      onClick={triggerFileDownload}
                      className="flex-1 h-11 px-5 rounded-xl bg-[#0d9488] hover:bg-[#0f766e] text-white dark:bg-[#10d9a0] dark:hover:bg-[#0ec28f] dark:text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>{t.details.directDownload}</span>
                    </button>
                  )}
                  <Link
                    to={`/license?key=${encodeURIComponent(orderResult.licenseKey)}`}
                    className={`${
                      orderResult.mismatchReason ? 'flex-1 ' : ''
                    }h-11 px-4 rounded-xl border border-teal-900/20 dark:border-teal-500/25 bg-white dark:bg-[#0b2329] text-xs font-semibold text-[#062326] dark:text-teal-100 inline-flex items-center justify-center gap-1.5 hover:bg-teal-50 dark:hover:bg-[#103038]`}
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>{t.details.checkLicenseStatus}</span>
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCheckoutSubmit} className="p-6 space-y-4">
                <p className="text-xs text-[#1e4347] dark:text-slate-300 leading-relaxed">
                  {t.details.checkoutSubtitle}
                </p>

                {/* Final Price Summary with compact collapsible Coupon toggle below */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#dff0ec] dark:bg-[#0c262d] border border-teal-900/15 dark:border-teal-500/20">
                    <span className="text-xs font-semibold text-[#062326] dark:text-teal-100">
                      {t.details.finalPrice} {appliedCoupon ? `(${appliedCoupon.code})` : ''}
                    </span>
                    <div className="flex items-center gap-2 font-mono">
                      {appliedCoupon && basePrice !== finalPrice && (
                        <span className="text-xs line-through text-[#4e777b] dark:text-teal-200/50">
                          {currencySymbol}{basePrice}
                        </span>
                      )}
                      <span className="text-lg font-bold text-[#062326] dark:text-[#2ee6b8]">
                        {currencySymbol}{finalPrice}
                      </span>
                    </div>
                  </div>

                  {/* Subtle expandable Coupon trigger (Namecheap / Daraz style) */}
                  {appliedCoupon ? (
                    <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-emerald-500/10 dark:bg-[#10d9a0]/12 border border-emerald-600/25 dark:border-[#10d9a0]/30 text-[11px]">
                      <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-emerald-900 dark:text-[#2ee6b8]">
                        <Tag className="w-3 h-3" />
                        <span>
                          {appliedCoupon.code} — {t.details.couponApplied} (
                          {appliedCoupon.discountType === 'percentage'
                            ? `${appliedCoupon.discountValue}%`
                            : `${currencySymbol}${appliedCoupon.discountValue}`}
                          )
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAppliedCoupon(null);
                          setCouponInput('');
                          setCouponError(null);
                          setShowCheckoutCoupon(false);
                        }}
                        className="text-emerald-800 dark:text-[#2ee6b8] hover:opacity-75 p-0.5 cursor-pointer"
                        aria-label={t.details.removeCoupon}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : !showCheckoutCoupon ? (
                    <div className="flex justify-end px-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setShowCheckoutCoupon(true);
                          setCouponError(null);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0d9488] dark:text-[#2ee6b8] hover:underline cursor-pointer"
                      >
                        <Tag className="w-3 h-3" />
                        <span>
                          {language === 'bn'
                            ? 'কুপন কোড ব্যবহার করুন'
                            : language === 'hi'
                            ? 'कूपन कोड उपयोग करें'
                            : 'Use coupon code'}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={couponInput}
                          onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              if (couponInput.trim() && !checkingCoupon) {
                                void handleApplyCoupon();
                              }
                            }
                          }}
                          autoFocus
                          placeholder={t.details.couponPlaceholder}
                          className="flex-1 h-8 px-2.5 rounded-lg border border-teal-900/20 dark:border-teal-500/25 bg-white dark:bg-[#06181d] font-mono text-[11px] text-[#062326] dark:text-white placeholder:text-[#4e777b] dark:placeholder:text-teal-200/45 focus:outline-none focus:ring-2 focus:ring-teal-500"
                        />
                        <button
                          type="button"
                          onClick={() => void handleApplyCoupon()}
                          disabled={checkingCoupon || !couponInput.trim()}
                          className="h-8 px-3 rounded-lg bg-[#07262a] text-[#2ee6b8] dark:bg-[#10d9a0] dark:text-slate-950 text-[11px] font-semibold hover:opacity-90 disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
                        >
                          {checkingCoupon ? '...' : t.details.applyCoupon}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowCheckoutCoupon(false);
                            setCouponError(null);
                          }}
                          className="h-8 w-8 rounded-lg border border-teal-900/15 dark:border-teal-500/20 text-[#4e777b] dark:text-teal-200/70 hover:bg-teal-900/5 inline-flex items-center justify-center shrink-0 cursor-pointer"
                          aria-label="Close coupon input"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {couponError && (
                        <p className="text-[11px] text-red-700 dark:text-red-400 px-0.5">
                          {couponError}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Payment Method Selector */}
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-[#062326] dark:text-teal-100 block">
                    {t.details.paymentMethodLabel}
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {paymentSettings.bkashEnabled && (
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('bkash')}
                        aria-label="bKash (Personal)"
                        aria-pressed={paymentMethod === 'bkash'}
                        className={`relative h-12 rounded-xl border-2 px-3 flex items-center justify-center transition-all cursor-pointer ${
                          paymentMethod === 'bkash'
                            ? 'border-[#E2136E] bg-pink-50/90 dark:bg-white shadow-xs ring-2 ring-pink-500/25'
                            : 'border-teal-900/15 dark:border-white/20 bg-white dark:bg-white/95 hover:border-pink-300'
                        }`}
                      >
                        <PaymentBrandLogo method="bkash" variant="selector" />
                        {paymentMethod === 'bkash' && (
                          <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#E2136E] text-white flex items-center justify-center">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </button>
                    )}
                    {paymentSettings.nagadEnabled && (
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('nagad')}
                        aria-label="Nagad (Personal)"
                        aria-pressed={paymentMethod === 'nagad'}
                        className={`relative h-12 rounded-xl border-2 px-3 flex items-center justify-center transition-all cursor-pointer ${
                          paymentMethod === 'nagad'
                            ? 'border-[#F25C19] bg-orange-50/90 dark:bg-white shadow-xs ring-2 ring-orange-500/25'
                            : 'border-teal-900/15 dark:border-white/20 bg-white dark:bg-white/95 hover:border-orange-300'
                        }`}
                      >
                        <PaymentBrandLogo method="nagad" variant="selector" />
                        {paymentMethod === 'nagad' && (
                          <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#F25C19] text-white flex items-center justify-center">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </button>
                    )}
                  </div>

                  {/* Admin Receiver Number Card */}
                  {(() => {
                    const activeNumber =
                      paymentMethod === 'bkash'
                        ? paymentSettings.bkashNumber
                        : paymentSettings.nagadNumber;
                    return (
                      <div className="rounded-xl border border-teal-900/15 dark:border-teal-500/20 bg-white dark:bg-[#051114] p-3 space-y-2">
                        <p className="text-[11px] text-[#2c595d] dark:text-teal-200/75 leading-relaxed">
                          <SendMoneyInstruction
                            language={language}
                            method={paymentMethod}
                            formattedAmount={`${currencySymbol}${finalPrice}`}
                          />
                        </p>
                        {activeNumber ? (
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-base font-bold text-[#062326] dark:text-white select-all">
                              {activeNumber}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard.writeText(activeNumber);
                                setCopiedPayNum(true);
                                setTimeout(() => setCopiedPayNum(false), 2000);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-[#dff0ec] dark:bg-[#0e2a31] text-[#062326] dark:text-[#2ee6b8] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              {copiedPayNum ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                              <span>{copiedPayNum ? t.details.copied : t.details.copyNumber}</span>
                            </button>
                          </div>
                        ) : (
                          <p className="text-xs text-amber-700 dark:text-amber-400">
                            Payment number not set yet. Admin can set it in Admin → Payments &amp; Licenses.
                          </p>
                        )}
                        {paymentSettings.paymentNote && (
                          <p className="text-[11px] text-[#1e4347] dark:text-slate-400 border-t border-teal-900/10 dark:border-teal-500/15 pt-1.5">
                            {paymentSettings.paymentNote}
                          </p>
                        )}
                      </div>
                    );
                  })()}
                </div>

                {/* Customer & Transaction Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-[#062326] dark:text-teal-100">
                      {t.details.customerNameLabel}
                    </label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="e.g. Arif Rahman"
                      className="mt-1 w-full h-10 px-3 rounded-xl border border-teal-900/20 dark:border-teal-500/25 bg-white dark:bg-[#051114] text-sm text-[#062326] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#062326] dark:text-teal-100">
                      {t.details.customerEmailLabel}
                    </label>
                    <input
                      type="email"
                      required
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="example@gmail.com"
                      className="mt-1 w-full h-10 px-3 rounded-xl border border-teal-900/20 dark:border-teal-500/25 bg-white dark:bg-[#051114] text-sm text-[#062326] dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-[#062326] dark:text-teal-100">
                      {t.details.senderPhoneLabel}
                    </label>
                    <input
                      type="tel"
                      required
                      value={senderPhone}
                      onChange={(e) => setSenderPhone(e.target.value)}
                      placeholder="017XXXXXXXX"
                      className="mt-1 w-full h-10 px-3 rounded-xl border border-teal-900/20 dark:border-teal-500/25 bg-white dark:bg-[#051114] text-sm font-mono text-[#062326] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-[#062326] dark:text-teal-100">
                      {t.details.trxIdLabel}
                    </label>
                    <input
                      type="text"
                      required
                      value={trxId}
                      onChange={(e) => setTrxId(e.target.value.toUpperCase())}
                      placeholder="BKA9X72LMQ"
                      className="mt-1 w-full h-10 px-3 rounded-xl border border-teal-900/20 dark:border-teal-500/25 bg-white dark:bg-[#051114] text-sm font-mono uppercase text-[#062326] dark:text-white"
                    />
                  </div>
                </div>

                {checkoutError && (
                  <div className="rounded-xl border border-red-300 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300">
                    {checkoutError}
                  </div>
                )}

                <div className="pt-0.5 flex flex-col items-center gap-2.5">
                  <div className="inline-flex items-center justify-center dark:bg-white/95 dark:px-3 dark:py-1 dark:rounded-lg">
                    <PaymentBrandLogo method={paymentMethod} variant="indicator" />
                  </div>
                  <button
                    type="submit"
                    disabled={checkoutSubmitting}
                    className="w-full h-11 rounded-xl bg-[#0d9488] hover:bg-[#0f766e] text-white dark:bg-[#10d9a0] dark:hover:bg-[#0ec28f] dark:text-slate-950 font-bold text-sm transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {checkoutSubmitting ? t.details.submittingCheckout : t.details.submitCheckout}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Fullscreen Screenshot Lightbox Modal */}
      {lightboxIndex !== null && galleryImages[lightboxIndex] && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxIndex(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxIndex(null)}
            aria-label="Close screenshot preview"
            className="absolute top-4 right-4 h-10 w-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          {galleryImages.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex(
                    (lightboxIndex - 1 + galleryImages.length) % galleryImages.length
                  );
                }}
                aria-label="Previous screenshot"
                className="absolute left-3 sm:left-6 h-11 w-11 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex((lightboxIndex + 1) % galleryImages.length);
                }}
                aria-label="Next screenshot"
                className="absolute right-3 sm:right-6 h-11 w-11 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </>
          )}

          <div
            className="max-w-5xl w-full flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={galleryImages[lightboxIndex]}
              alt={`${item.name} screenshot ${lightboxIndex + 1}`}
              referrerPolicy="no-referrer"
              className="max-h-[82vh] w-auto max-w-full rounded-xl object-contain shadow-2xl"
            />
            <span className="font-mono text-xs text-zinc-300 tabular-nums">
              {lightboxIndex + 1} / {galleryImages.length}
            </span>
          </div>
        </div>
      )}

      {stepImagePreview && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setStepImagePreview(null)}
        >
          <button
            type="button"
            onClick={() => setStepImagePreview(null)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer transition-colors"
            aria-label="Close image preview"
          >
            <X className="w-5 h-5" />
          </button>

          <div
            className="max-w-5xl w-full flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={stepImagePreview.src}
              alt={stepImagePreview.alt}
              referrerPolicy="no-referrer"
              className="max-h-[84vh] w-auto max-w-full rounded-xl object-contain shadow-2xl"
            />
            <span className="font-mono text-xs text-zinc-300">{stepImagePreview.alt}</span>
          </div>
        </div>
      )}
    </main>
  );
}
