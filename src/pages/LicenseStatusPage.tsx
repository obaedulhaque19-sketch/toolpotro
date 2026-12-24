import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { doc, getDoc, onSnapshot, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Tag,
} from 'lucide-react';
import { db } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { PaymentBrandLogo, SendMoneyInstruction } from '../components/PaymentBrandLogo';
import { getPlanBadgeText, getPlanHighlightMeta, hasCompareAtPrice } from '../utils/plans';
import type {
  CouponCode,
  CurrencyCode,
  LicenseRecord,
  PaymentDisplaySettings,
  SoftwareItem,
  SubscriptionPlan,
} from '../types';

interface VerifyApiResult {
  valid: boolean;
  status: string;
  softwareId?: string;
  softwareName?: string;
  planName?: string;
  expiresAtMs?: number;
  graceUntilMs?: number;
  maxDevices?: number;
  activeDevices?: number;
  maxTransfersPerMonth?: number;
  transfersRemaining?: number;
  fixUrl?: string;
  buyUrl?: string;
  message?: string;
}

interface PendingRenewalState {
  orderId: string;
  trxId: string;
  paymentMethod: 'bkash' | 'nagad';
  senderPhone: string;
  planName: string;
  durationDays: number;
  amount: number;
  mismatchReason?: string;
}

const DAY_MS = 86400 * 1000;

function maskSensitiveToken(raw: string | undefined): string {
  const clean = (raw || '').trim();
  if (!clean) return '—';
  if (clean.length <= 5) return clean[0] + '****';
  if (clean.length <= 8) return `${clean.slice(0, 2)}****${clean.slice(-2)}`;
  return `${clean.slice(0, 3)}****${clean.slice(-3)}`;
}

function roundMoney2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function LicenseStatusPage() {
  const { t, language } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialKey = (searchParams.get('key') || '').trim().toUpperCase();
  const wantsRenewFocus = searchParams.get('renew') === '1';
  const renewSectionRef = useRef<HTMLDivElement | null>(null);

  const [keyInput, setKeyInput] = useState(initialKey);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [licenseDoc, setLicenseDoc] = useState<LicenseRecord | null>(null);
  const [verifyResult, setVerifyResult] = useState<VerifyApiResult | null>(null);
  const [softwareDoc, setSoftwareDoc] = useState<SoftwareItem | null>(null);
  const [loadingSoftware, setLoadingSoftware] = useState(false);

  // Payment display numbers for resubmit & renewal instructions
  const [paymentSettings, setPaymentSettings] = useState<PaymentDisplaySettings>({
    bkashNumber: '',
    nagadNumber: '',
    bkashEnabled: true,
    nagadEnabled: true,
    paymentNote: '',
    defaultGraceHours: 2,
  });
  const [copiedNum, setCopiedNum] = useState<string | null>(null);

  // Resubmit form state (existing initial payment_required flow)
  const [resubmitMethod, setResubmitMethod] = useState<'bkash' | 'nagad'>('bkash');
  const [resubmitPhone, setResubmitPhone] = useState('');
  const [resubmitTrx, setResubmitTrx] = useState('');
  const [resubmitting, setResubmitting] = useState(false);
  const [resubmitMsg, setResubmitMsg] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  // Renewal section state
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<CouponCode | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  const [renewMethod, setRenewMethod] = useState<'bkash' | 'nagad'>('bkash');
  const [renewPhone, setRenewPhone] = useState('');
  const [renewTrx, setRenewTrx] = useState('');
  const [renewSubmitting, setRenewSubmitting] = useState(false);
  const [renewMsg, setRenewMsg] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);
  const [pendingRenewal, setPendingRenewal] = useState<PendingRenewalState | null>(null);
  const [recheckingSms, setRecheckingSms] = useState(false);

  useEffect(() => {
    document.title = `${t.licensePage.title} — Toolpotro`;
    return () => {
      document.title = 'Toolpotro — Verified Software, Apps & Extensions';
    };
  }, [t.licensePage.title]);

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

  useEffect(() => {
    if (!paymentSettings.bkashEnabled && paymentSettings.nagadEnabled) {
      setResubmitMethod('nagad');
      setRenewMethod('nagad');
    } else if (paymentSettings.bkashEnabled && !paymentSettings.nagadEnabled) {
      setResubmitMethod('bkash');
      setRenewMethod('bkash');
    }
  }, [paymentSettings.bkashEnabled, paymentSettings.nagadEnabled]);

  const fetchSoftwareForLicense = useCallback(async (softwareId: string) => {
    if (!softwareId) {
      setSoftwareDoc(null);
      return;
    }
    setLoadingSoftware(true);
    try {
      let targetId = softwareId;
      let swSnap = await getDoc(doc(db, 'software', targetId));

      if (!swSnap.exists()) {
        // Follow 301 slug redirects if package slug was renamed
        const redirSnap = await getDoc(doc(db, 'settings', 'redirects'));
        if (redirSnap.exists()) {
          const map = (redirSnap.data()?.map || redirSnap.data() || {}) as Record<string, unknown>;
          for (let i = 0; i < 5; i += 1) {
            const next = typeof map[targetId] === 'string' ? (map[targetId] as string) : '';
            if (!next || next === targetId) break;
            targetId = next;
          }
          swSnap = await getDoc(doc(db, 'software', targetId));
        }
      }

      if (swSnap.exists()) {
        setSoftwareDoc({ id: swSnap.id, ...(swSnap.data() as Omit<SoftwareItem, 'id'>) });
      } else {
        setSoftwareDoc(null);
      }
    } catch {
      setSoftwareDoc(null);
    } finally {
      setLoadingSoftware(false);
    }
  }, []);

  const lookupLicense = useCallback(
    async (rawKey: string) => {
      const cleanKey = rawKey.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
      if (!cleanKey || cleanKey.length < 8) {
        setErrorMsg(t.licensePage.notFound);
        setLicenseDoc(null);
        setVerifyResult(null);
        setSoftwareDoc(null);
        return;
      }

      setLoading(true);
      setErrorMsg(null);
      setResubmitMsg(null);

      try {
        const snap = await getDoc(doc(db, 'licenses', cleanKey));
        if (!snap.exists()) {
          setLicenseDoc(null);
          setVerifyResult(null);
          setSoftwareDoc(null);
          setErrorMsg(t.licensePage.notFound);
          setLoading(false);
          return;
        }

        const lic = { id: snap.id, ...(snap.data() as Omit<LicenseRecord, 'id'>) };
        setLicenseDoc(lic);
        const preferred = lic.resubmittedPaymentMethod || lic.paymentMethod;
        if (preferred === 'nagad' || preferred === 'bkash') {
          setResubmitMethod(preferred);
          setRenewMethod(preferred);
        }

        const [apiRes] = await Promise.all([
          fetch(`/api/license/verify?key=${encodeURIComponent(cleanKey)}`),
          fetchSoftwareForLicense(lic.softwareId),
        ]);
        const apiJson = (await apiRes.json()) as VerifyApiResult;
        setVerifyResult(apiJson);
      } catch {
        setErrorMsg(t.licensePage.notFound);
      } finally {
        setLoading(false);
      }
    },
    [fetchSoftwareForLicense, t.licensePage.notFound]
  );

  useEffect(() => {
    if (initialKey) {
      void lookupLicense(initialKey);
    }
  }, [initialKey, lookupLicense]);

  // Smoothly scroll to the renewal section when navigated via ?renew=1 from the app
  useEffect(() => {
    if (wantsRenewFocus && licenseDoc && !loading && renewSectionRef.current) {
      const timer = window.setTimeout(() => {
        renewSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);
      return () => window.clearTimeout(timer);
    }
  }, [wantsRenewFocus, licenseDoc, loading]);

  const availablePlans = useMemo<SubscriptionPlan[]>(() => {
    if (!softwareDoc || softwareDoc.status !== 'active') return [];
    const customPlans = (softwareDoc.plans || []).filter((p) => Number(p.price) > 0);
    if (customPlans.length > 0) return customPlans;
    if (Number(softwareDoc.price) > 0) {
      return [
        {
          id: 'standard',
          name: 'Standard License',
          durationDays: 365,
          price: Number(softwareDoc.price),
        },
      ];
    }
    return [];
  }, [softwareDoc]);

  useEffect(() => {
    if (availablePlans.length === 0) {
      setSelectedPlanId('');
      return;
    }
    if (!availablePlans.some((p) => p.id === selectedPlanId)) {
      setSelectedPlanId(availablePlans[0].id);
    }
  }, [availablePlans, selectedPlanId]);

  const selectedPlan = useMemo(
    () => availablePlans.find((p) => p.id === selectedPlanId) || availablePlans[0] || null,
    [availablePlans, selectedPlanId]
  );

  const renewalCurrency: CurrencyCode =
    softwareDoc?.currency === 'USD' || licenseDoc?.currency === 'USD' ? 'USD' : 'BDT';
  const currencySymbol = (licenseDoc?.currency === 'USD' ? '$' : '৳');
  const renewalCurrencySymbol = renewalCurrency === 'USD' ? '$' : '৳';

  const baseRenewalPrice = selectedPlan ? roundMoney2(Number(selectedPlan.price)) : 0;
  const renewalDiscount = useMemo(() => {
    if (!appliedCoupon || baseRenewalPrice <= 0) return 0;
    const raw =
      appliedCoupon.discountType === 'percentage'
        ? (baseRenewalPrice * Number(appliedCoupon.discountValue || 0)) / 100
        : Number(appliedCoupon.discountValue || 0);
    return roundMoney2(Math.min(baseRenewalPrice, Math.max(0, raw)));
  }, [appliedCoupon, baseRenewalPrice]);
  const finalRenewalPrice = Math.max(0, roundMoney2(baseRenewalPrice - renewalDiscount));

  const handleApplyCoupon = async () => {
    const cleanCode = couponInput
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '');
    if (!cleanCode || !softwareDoc) return;

    setApplyingCoupon(true);
    setCouponError(null);
    try {
      const snap = await getDoc(doc(db, 'coupons', cleanCode));
      if (!snap.exists()) {
        setAppliedCoupon(null);
        setCouponError(t.details.couponInvalid);
        return;
      }
      const c = { id: snap.id, ...(snap.data() as Omit<CouponCode, 'id'>) };
      if (!c.active) {
        setAppliedCoupon(null);
        setCouponError(t.details.couponInvalid);
        return;
      }
      if (c.expiryDate) {
        const expMs = new Date(`${c.expiryDate}T23:59:59`).getTime();
        if (Number.isFinite(expMs) && Date.now() > expMs) {
          setAppliedCoupon(null);
          setCouponError(t.details.couponInvalid);
          return;
        }
      }
      if (c.usageLimit > 0 && (c.usedCount || 0) >= c.usageLimit) {
        setAppliedCoupon(null);
        setCouponError(t.details.couponInvalid);
        return;
      }
      if (c.scope === 'specific' && !(c.targetSoftwareIds || []).includes(softwareDoc.id)) {
        setAppliedCoupon(null);
        setCouponError(t.details.couponInvalid);
        return;
      }
      setAppliedCoupon(c);
      setCouponError(null);
    } catch {
      setAppliedCoupon(null);
      setCouponError(t.details.couponInvalid);
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanKey = keyInput.trim().toUpperCase();
    if (cleanKey) {
      setPendingRenewal(null);
      setRenewMsg(null);
      setAppliedCoupon(null);
      setCouponInput('');
      setCouponError(null);
      setSearchParams({ key: cleanKey });
      void lookupLicense(cleanKey);
    }
  };

  const handleResubmitTrx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!licenseDoc || resubmitting) return;
    const cleanPhone = resubmitPhone.trim().slice(0, 30);
    const cleanTrx = resubmitTrx
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 60);

    if (cleanPhone.length < 4 || cleanTrx.length < 4) {
      setResubmitMsg({
        type: 'error',
        text: 'Please enter a valid sender phone number and Transaction ID (TrxID).',
      });
      return;
    }

    setResubmitting(true);
    setResubmitMsg(null);

    try {
      await updateDoc(doc(db, 'licenses', licenseDoc.licenseKey), {
        resubmittedTrxId: cleanTrx,
        resubmittedPhone: cleanPhone,
        resubmittedPaymentMethod: resubmitMethod,
        resubmittedAtMs: Date.now(),
        updatedAt: serverTimestamp(),
      });

      const matchResp = await fetch('/api/payments/match-trx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trxId: cleanTrx,
          licenseKey: licenseDoc.licenseKey,
          orderId: licenseDoc.orderId,
          paymentMethod: resubmitMethod,
          senderPhone: cleanPhone,
        }),
      });
      const matchJson = (await matchResp.json()) as {
        matched?: boolean;
        reason?: string;
        paidAmount?: number;
        expectedAmount?: number;
        receivedProvider?: string;
      };

      await lookupLicense(licenseDoc.licenseKey);

      if (matchJson.matched) {
        setResubmitMsg({ type: 'success', text: t.licensePage.resubmitSuccessMatched });
      } else if (matchJson.reason === 'already_used') {
        setResubmitMsg({
          type: 'error',
          text: 'This Transaction ID (TrxID) has already been used for another order.',
        });
      } else if (matchJson.reason === 'insufficient_amount') {
        setResubmitMsg({
          type: 'error',
          text: `Paid amount (${currencySymbol}${matchJson.paidAmount ?? '?'}) is less than required (${currencySymbol}${matchJson.expectedAmount ?? licenseDoc.amount}).`,
        });
      } else if (matchJson.reason === 'provider_mismatch') {
        setResubmitMsg({
          type: 'error',
          text: `Provider mismatch: received SMS is ${(matchJson.receivedProvider || '').toUpperCase()}, but ${resubmitMethod.toUpperCase()} was selected.`,
        });
      } else if (matchJson.reason === 'phone_mismatch') {
        setResubmitMsg({
          type: 'error',
          text: 'Sender phone number does not match the payment SMS received by the server.',
        });
      } else {
        setResubmitMsg({ type: 'info', text: t.licensePage.resubmitSuccessPending });
      }
      setResubmitTrx('');
      setResubmitPhone('');
    } catch (err) {
      setResubmitMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update TrxID.',
      });
    } finally {
      setResubmitting(false);
    }
  };

  const handleRenewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!licenseDoc || !selectedPlan || renewSubmitting) return;

    const cleanPhone = renewPhone.trim().slice(0, 30);
    const cleanTrx = renewTrx
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 60);

    if (cleanPhone.length < 4 || cleanTrx.length < 4) {
      setRenewMsg({
        type: 'error',
        text: 'Please enter a valid sender phone number and Transaction ID (TrxID).',
      });
      return;
    }

    setRenewSubmitting(true);
    setRenewMsg(null);
    setPendingRenewal(null);

    try {
      const resp = await fetch('/api/payments/renew-license', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          licenseKey: licenseDoc.licenseKey,
          planId: selectedPlan.id,
          couponCode: appliedCoupon?.code || undefined,
          paymentMethod: renewMethod,
          senderPhone: cleanPhone,
          trxId: cleanTrx,
        }),
      });

      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        message?: string;
        orderId?: string;
        status?: 'verified' | 'pending';
        mismatchReason?: string;
        amount?: number;
        planName?: string;
        durationDays?: number;
      };

      if (!resp.ok || !data.ok || !data.orderId) {
        if (
          data.error === 'coupon_invalid' ||
          data.error === 'coupon_expired' ||
          data.error === 'coupon_limit_reached' ||
          data.error === 'coupon_not_applicable'
        ) {
          setAppliedCoupon(null);
          setCouponError(data.message || t.details.couponInvalid);
        }
        setRenewMsg({
          type: 'error',
          text: data.message || 'Renewal request failed. Please try again.',
        });
        return;
      }

      if (data.status === 'verified') {
        setRenewMsg({ type: 'success', text: t.licensePage.renewSuccessVerified });
        setRenewTrx('');
        setRenewPhone('');
        setAppliedCoupon(null);
        setCouponInput('');
        await lookupLicense(licenseDoc.licenseKey);
      } else {
        setPendingRenewal({
          orderId: data.orderId,
          trxId: cleanTrx,
          paymentMethod: renewMethod,
          senderPhone: cleanPhone,
          planName: data.planName || selectedPlan.name,
          durationDays: data.durationDays ?? selectedPlan.durationDays,
          amount: typeof data.amount === 'number' ? data.amount : finalRenewalPrice,
          mismatchReason: data.mismatchReason,
        });
        setRenewMsg({
          type: data.mismatchReason ? 'error' : 'info',
          text: data.mismatchReason || t.licensePage.renewSuccessPending,
        });
        setRenewTrx('');
        setRenewPhone('');
      }
    } catch (err) {
      setRenewMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Renewal request failed. Please try again.',
      });
    } finally {
      setRenewSubmitting(false);
    }
  };

  const handleRecheckRenewalSms = async () => {
    if (!licenseDoc || !pendingRenewal || recheckingSms) return;
    setRecheckingSms(true);
    try {
      const resp = await fetch('/api/payments/match-trx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trxId: pendingRenewal.trxId,
          licenseKey: licenseDoc.licenseKey,
          orderId: pendingRenewal.orderId,
          paymentMethod: pendingRenewal.paymentMethod,
          senderPhone: pendingRenewal.senderPhone,
        }),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        matched?: boolean;
        reason?: string;
        paidAmount?: number;
        expectedAmount?: number;
        receivedProvider?: string;
      };
      if (json.matched) {
        setPendingRenewal(null);
        setRenewMsg({ type: 'success', text: t.licensePage.renewSuccessVerified });
        await lookupLicense(licenseDoc.licenseKey);
      } else if (json.reason === 'insufficient_amount') {
        setRenewMsg({
          type: 'error',
          text: `Paid amount (${renewalCurrencySymbol}${json.paidAmount ?? '?'}) is less than required (${renewalCurrencySymbol}${json.expectedAmount ?? pendingRenewal.amount}).`,
        });
      } else if (json.reason === 'provider_mismatch') {
        setRenewMsg({
          type: 'error',
          text: `Provider mismatch: received SMS is ${(json.receivedProvider || '').toUpperCase()}, but ${pendingRenewal.paymentMethod.toUpperCase()} was selected.`,
        });
      } else if (json.reason === 'phone_mismatch') {
        setRenewMsg({
          type: 'error',
          text: 'Sender phone number does not match the payment SMS received by the server.',
        });
      } else {
        setRenewMsg({ type: 'info', text: t.licensePage.renewSuccessPending });
      }
    } finally {
      setRecheckingSms(false);
    }
  };

  const effectiveStatus = verifyResult?.status || licenseDoc?.status || '';
  const canResubmit = effectiveStatus === 'payment_required';
  const nowMs = Date.now();
  const expiresAtMs = Number(verifyResult?.expiresAtMs ?? licenseDoc?.expiresAtMs ?? 0);
  const isLifetime = licenseDoc ? expiresAtMs === 0 : false;
  const remainingMs = !isLifetime && expiresAtMs > 0 ? expiresAtMs - nowMs : 0;
  const remainingDaysCeil = remainingMs > 0 ? Math.ceil(remainingMs / DAY_MS) : 0;
  const expiredDaysAgo = remainingMs < 0 ? Math.max(1, Math.floor(Math.abs(remainingMs) / DAY_MS)) : 0;

  const activeDevices =
    typeof verifyResult?.activeDevices === 'number'
      ? verifyResult.activeDevices
      : licenseDoc?.boundDevices?.length || 0;
  const maxDevices =
    typeof verifyResult?.maxDevices === 'number'
      ? verifyResult.maxDevices
      : licenseDoc?.maxDevices || 1;

  const maxTransfers =
    typeof verifyResult?.maxTransfersPerMonth === 'number'
      ? verifyResult.maxTransfersPerMonth
      : typeof licenseDoc?.maxTransfersPerMonth === 'number'
      ? licenseDoc.maxTransfersPerMonth
      : typeof softwareDoc?.maxTransfersPerMonth === 'number'
      ? softwareDoc.maxTransfersPerMonth
      : 3;

  const transfersRemaining = (() => {
    if (typeof verifyResult?.transfersRemaining === 'number') {
      return verifyResult.transfersRemaining;
    }
    const windowStart = Number(licenseDoc?.transferWindowStartMs || 0);
    const used =
      windowStart > 0 && nowMs - windowStart < 30 * DAY_MS
        ? Math.max(0, Number(licenseDoc?.transferCount || 0))
        : 0;
    return Math.max(0, maxTransfers - used);
  })();

  // Live renewal expiry projection
  const projectedStats = useMemo(() => {
    if (!selectedPlan || !licenseDoc) return null;
    if (selectedPlan.durationDays === 0) {
      return {
        isLifetimePlan: true,
        currentDays: remainingDaysCeil,
        addedDays: 0,
        totalDays: 0,
        newExpiryDateStr: t.licensePage.lifetimeLabel,
      };
    }
    const baseMs = expiresAtMs > nowMs ? expiresAtMs : nowMs;
    const newExpiryMs = baseMs + selectedPlan.durationDays * DAY_MS;
    const totalDays = Math.max(1, Math.ceil((newExpiryMs - nowMs) / DAY_MS));
    return {
      isLifetimePlan: false,
      currentDays: remainingDaysCeil,
      addedDays: selectedPlan.durationDays,
      totalDays,
      newExpiryDateStr: new Date(newExpiryMs).toLocaleDateString(),
    };
  }, [selectedPlan, licenseDoc, expiresAtMs, nowMs, remainingDaysCeil, t.licensePage.lifetimeLabel]);

  const showRenewSection =
    Boolean(licenseDoc) && effectiveStatus !== 'revoked' && !isLifetime && !canResubmit;

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      <Link
        to="/"
        className="inline-flex items-center gap-2 text-sm font-medium text-[#184549] hover:text-[#062326] dark:text-teal-200/80 dark:hover:text-[#2ee6b8] transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        {t.details.backToCatalog}
      </Link>

      {/* Lookup Card */}
      <section className="rounded-2xl border border-teal-900/15 dark:border-teal-500/20 bg-[#f2faf8]/95 dark:bg-[#081a1f]/95 backdrop-blur-xs p-5 sm:p-8 space-y-5 shadow-sm">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#062326] dark:text-white flex items-center gap-2.5">
            <KeyRound className="w-6 h-6 text-[#0d9488] dark:text-[#2ee6b8] shrink-0" />
            <span>{t.licensePage.title}</span>
          </h1>
          <p className="text-sm text-[#1e4347] dark:text-slate-300">
            {t.licensePage.subtitle}
          </p>
        </div>

        <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#4e777b] dark:text-teal-200/50 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value.toUpperCase())}
              placeholder={t.licensePage.keyPlaceholder}
              className="w-full h-11 pl-10 pr-4 rounded-xl border border-teal-900/20 dark:border-teal-500/25 bg-white dark:bg-[#051114] font-mono text-sm text-[#062326] dark:text-white uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !keyInput.trim()}
            className="h-11 px-6 rounded-xl bg-[#0d9488] hover:bg-[#0f766e] text-white dark:bg-[#10d9a0] dark:hover:bg-[#0ec28f] dark:text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer shrink-0"
          >
            {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            <span>{loading ? t.licensePage.checking : t.licensePage.checkBtn}</span>
          </button>
        </form>

        {errorMsg && (
          <div className="rounded-xl border border-red-300 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-3.5 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </section>

      {/* License Details Result */}
      {licenseDoc && (
        <section className="rounded-2xl border border-teal-900/15 dark:border-teal-500/20 bg-[#f2faf8]/95 dark:bg-[#081a1f]/95 backdrop-blur-xs p-5 sm:p-8 space-y-6 shadow-sm">
          {/* Status Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-teal-900/10 dark:border-teal-500/15">
            <div className="space-y-1 min-w-0">
              <p className="font-mono text-xs text-[#2c595d] dark:text-teal-200/70 truncate">
                {licenseDoc.softwareName} · {licenseDoc.planName || 'Standard'}
              </p>
              <h2 className="font-mono text-lg sm:text-xl font-bold text-[#062326] dark:text-white tracking-wider break-all">
                {licenseDoc.licenseKey}
              </h2>
            </div>

            <div className="shrink-0">
              {effectiveStatus === 'verified' && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 text-xs font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                  {t.licensePage.statusVerified}
                </span>
              )}
              {effectiveStatus === 'provisional' && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-500/15 text-teal-800 dark:text-[#2ee6b8] text-xs font-bold">
                  <Clock className="w-4 h-4" />
                  {t.licensePage.statusProvisional}
                </span>
              )}
              {effectiveStatus === 'payment_required' && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300 text-xs font-bold">
                  <Lock className="w-4 h-4" />
                  {t.licensePage.statusLocked}
                </span>
              )}
              {effectiveStatus === 'expired' && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300 text-xs font-bold">
                  <AlertTriangle className="w-4 h-4" />
                  {t.licensePage.statusExpired}
                </span>
              )}
              {effectiveStatus === 'revoked' && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/15 text-red-700 dark:text-red-300 text-xs font-bold">
                  <ShieldAlert className="w-4 h-4" />
                  {t.licensePage.statusRevoked}
                </span>
              )}
            </div>
          </div>

          {/* Complete License Metadata Grid (Mobile 2-col, Desktop 3-col) */}
          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4 text-sm">
            <div className="rounded-xl bg-white/75 dark:bg-[#051114]/75 border border-teal-900/10 dark:border-teal-500/15 p-3">
              <dt className="text-[11px] text-[#2c595d] dark:text-teal-200/70">
                {t.licensePage.remainingLabel}
              </dt>
              <dd
                className={`font-mono text-sm font-bold mt-0.5 tabular-nums ${
                  isLifetime
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : remainingMs < 0
                    ? 'text-red-600 dark:text-red-400'
                    : remainingDaysCeil <= 5
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {isLifetime
                  ? t.licensePage.lifetimeLabel
                  : remainingMs < 0
                  ? `${expiredDaysAgo} ${t.licensePage.expiredAgoSuffix}`
                  : remainingDaysCeil === 0
                  ? t.licensePage.expiresToday
                  : `${remainingDaysCeil} ${t.licensePage.daysLeftSuffix}`}
              </dd>
            </div>

            <div className="rounded-xl bg-white/75 dark:bg-[#051114]/75 border border-teal-900/10 dark:border-teal-500/15 p-3">
              <dt className="text-[11px] text-[#2c595d] dark:text-teal-200/70">
                {t.licensePage.expiresLabel}
              </dt>
              <dd className="font-mono text-sm font-semibold text-[#062326] dark:text-white mt-0.5 tabular-nums">
                {!isLifetime && expiresAtMs > 0
                  ? new Date(expiresAtMs).toLocaleDateString()
                  : t.licensePage.lifetimeLabel}
              </dd>
            </div>

            <div className="rounded-xl bg-white/75 dark:bg-[#051114]/75 border border-teal-900/10 dark:border-teal-500/15 p-3">
              <dt className="text-[11px] text-[#2c595d] dark:text-teal-200/70">
                {t.licensePage.devicesLabel}
              </dt>
              <dd className="font-mono text-sm font-semibold text-[#062326] dark:text-white mt-0.5 tabular-nums">
                {activeDevices} / {maxDevices}
              </dd>
            </div>

            <div className="rounded-xl bg-white/75 dark:bg-[#051114]/75 border border-teal-900/10 dark:border-teal-500/15 p-3">
              <dt className="text-[11px] text-[#2c595d] dark:text-teal-200/70">
                {t.licensePage.shiftsLabel}
              </dt>
              <dd className="font-mono text-sm font-semibold text-[#062326] dark:text-white mt-0.5 tabular-nums">
                {transfersRemaining} / {maxTransfers}
              </dd>
            </div>

            <div className="rounded-xl bg-white/75 dark:bg-[#051114]/75 border border-teal-900/10 dark:border-teal-500/15 p-3">
              <dt className="text-[11px] text-[#2c595d] dark:text-teal-200/70">
                {t.licensePage.planAmountLabel}
              </dt>
              <dd className="font-mono text-sm font-semibold text-[#062326] dark:text-white mt-0.5 tabular-nums">
                {currencySymbol}{licenseDoc.amount}
              </dd>
            </div>

            <div className="rounded-xl bg-white/75 dark:bg-[#051114]/75 border border-teal-900/10 dark:border-teal-500/15 p-3">
              <dt className="text-[11px] text-[#2c595d] dark:text-teal-200/70">
                {t.licensePage.lastTrxLabel}
              </dt>
              <dd className="font-mono text-sm font-semibold text-[#062326] dark:text-white mt-0.5 truncate">
                {maskSensitiveToken(licenseDoc.resubmittedTrxId || licenseDoc.trxId)}
              </dd>
            </div>
          </dl>

          {verifyResult?.message && effectiveStatus !== 'verified' && (
            <p className="text-xs text-[#1e4347] dark:text-slate-300 bg-white/70 dark:bg-[#051114] border border-teal-900/10 dark:border-teal-500/15 rounded-xl p-3">
              {verifyResult.message}
            </p>
          )}

          {effectiveStatus === 'revoked' && (
            <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/40 rounded-xl p-3">
              {t.licensePage.revokedNoRenew}
            </p>
          )}

          {isLifetime && effectiveStatus !== 'revoked' && (
            <p className="text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3">
              {t.licensePage.lifetimeNoRenew}
            </p>
          )}

          {resubmitMsg && resubmitMsg.type === 'success' && !canResubmit && (
            <div className="rounded-xl p-3.5 text-xs font-medium bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/25">
              {resubmitMsg.text}
            </div>
          )}

          {/* Resubmit / Unlock TrxID Section (shown only when status is payment_required) */}
          {canResubmit && (
            <div className="rounded-xl border border-teal-900/15 dark:border-teal-500/20 bg-white/80 dark:bg-[#051114] p-4 sm:p-5 space-y-4">
              <div>
                <h3 className="font-display text-base font-bold text-[#062326] dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#0d9488] dark:text-[#2ee6b8]" />
                  {t.licensePage.resubmitTitle}
                </h3>
                <p className="text-xs text-[#2c595d] dark:text-teal-200/75 mt-1">
                  {t.licensePage.resubmitSubtitle}
                </p>
              </div>

              <form onSubmit={handleResubmitTrx} className="space-y-3.5">
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-[#062326] dark:text-teal-100 block">
                    {t.details.paymentMethodLabel}
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {paymentSettings.bkashEnabled && (
                      <button
                        type="button"
                        onClick={() => setResubmitMethod('bkash')}
                        aria-label="bKash (Personal)"
                        aria-pressed={resubmitMethod === 'bkash'}
                        className={`relative h-12 rounded-xl border-2 px-3 flex items-center justify-center transition-all cursor-pointer ${
                          resubmitMethod === 'bkash'
                            ? 'border-[#E2136E] bg-pink-50/90 dark:bg-white shadow-xs ring-2 ring-pink-500/25'
                            : 'border-teal-900/15 dark:border-white/20 bg-white dark:bg-white/95 hover:border-pink-300'
                        }`}
                      >
                        <PaymentBrandLogo method="bkash" variant="selector" />
                        {resubmitMethod === 'bkash' && (
                          <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#E2136E] text-white flex items-center justify-center">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </button>
                    )}
                    {paymentSettings.nagadEnabled && (
                      <button
                        type="button"
                        onClick={() => setResubmitMethod('nagad')}
                        aria-label="Nagad (Personal)"
                        aria-pressed={resubmitMethod === 'nagad'}
                        className={`relative h-12 rounded-xl border-2 px-3 flex items-center justify-center transition-all cursor-pointer ${
                          resubmitMethod === 'nagad'
                            ? 'border-[#F25C19] bg-orange-50/90 dark:bg-white shadow-xs ring-2 ring-orange-500/25'
                            : 'border-teal-900/15 dark:border-white/20 bg-white dark:bg-white/95 hover:border-orange-300'
                        }`}
                      >
                        <PaymentBrandLogo method="nagad" variant="selector" />
                        {resubmitMethod === 'nagad' && (
                          <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#F25C19] text-white flex items-center justify-center">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </button>
                    )}
                  </div>

                  {(() => {
                    const activeNumber =
                      resubmitMethod === 'bkash'
                        ? paymentSettings.bkashNumber
                        : paymentSettings.nagadNumber;
                    return (
                      <div className="rounded-xl border border-teal-900/15 dark:border-teal-500/20 bg-[#f7fcfa] dark:bg-[#081a1f] p-3 space-y-2">
                        <p className="text-[11px] text-[#2c595d] dark:text-teal-200/75 leading-relaxed">
                          <SendMoneyInstruction
                            language={language}
                            method={resubmitMethod}
                            formattedAmount={`${currencySymbol}${licenseDoc.amount}`}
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
                                setCopiedNum(`resubmit-${resubmitMethod}`);
                                setTimeout(() => setCopiedNum(null), 2000);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-[#dff0ec] dark:bg-[#0e2a31] text-[#062326] dark:text-[#2ee6b8] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              {copiedNum === `resubmit-${resubmitMethod}` ? (
                                <Check className="w-3 h-3" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              <span>
                                {copiedNum === `resubmit-${resubmitMethod}`
                                  ? t.details.copied
                                  : t.details.copyNumber}
                              </span>
                            </button>
                          </div>
                        ) : (
                          <p className="text-xs text-amber-700 dark:text-amber-400">
                            Payment number not set yet.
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="tel"
                    required
                    value={resubmitPhone}
                    onChange={(e) => setResubmitPhone(e.target.value)}
                    placeholder={t.licensePage.senderPhonePlaceholder}
                    className="h-10 px-3 rounded-xl border border-teal-900/20 dark:border-teal-500/25 bg-[#f7fcfa] dark:bg-[#081a1f] font-mono text-xs text-[#062326] dark:text-white"
                  />
                  <input
                    type="text"
                    required
                    value={resubmitTrx}
                    onChange={(e) => setResubmitTrx(e.target.value.toUpperCase())}
                    placeholder={t.licensePage.trxPlaceholder}
                    className="h-10 px-3 rounded-xl border border-teal-900/20 dark:border-teal-500/25 bg-[#f7fcfa] dark:bg-[#081a1f] font-mono text-xs uppercase text-[#062326] dark:text-white"
                  />
                </div>

                <div className="pt-0.5 flex flex-col items-center gap-2.5">
                  <div className="inline-flex items-center justify-center dark:bg-white/95 dark:px-3 dark:py-1 dark:rounded-lg">
                    <PaymentBrandLogo method={resubmitMethod} variant="indicator" />
                  </div>
                  <button
                    type="submit"
                    disabled={resubmitting}
                    className="w-full h-10 px-4 rounded-xl bg-[#0d9488] hover:bg-[#0f766e] text-white dark:bg-[#10d9a0] dark:hover:bg-[#0ec28f] dark:text-slate-950 font-bold text-xs transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {resubmitting ? '...' : t.licensePage.resubmitBtn}
                  </button>
                </div>
              </form>

              {resubmitMsg && (
                <div
                  className={`rounded-lg p-3 text-xs font-medium ${
                    resubmitMsg.type === 'success'
                      ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                      : resubmitMsg.type === 'error'
                      ? 'bg-red-500/15 text-red-700 dark:text-red-300'
                      : 'bg-teal-500/15 text-teal-800 dark:text-[#2ee6b8]'
                  }`}
                >
                  {resubmitMsg.text}
                </div>
              )}
            </div>
          )}

          {/* Direct Same-Key Renewal / Extend Section */}
          {showRenewSection && (
            <div
              ref={renewSectionRef}
              id="renew-section"
              className="scroll-mt-20 rounded-xl border border-teal-900/15 dark:border-teal-500/25 bg-white/85 dark:bg-[#051114] p-4 sm:p-6 space-y-5"
            >
              <div className="space-y-1">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#062326] dark:text-white flex items-center gap-2">
                  <CalendarPlus className="w-5 h-5 text-[#0d9488] dark:text-[#2ee6b8] shrink-0" />
                  <span>{t.licensePage.renewTitle}</span>
                </h3>
                <p className="text-xs text-[#2c595d] dark:text-teal-200/75 leading-relaxed">
                  {t.licensePage.renewSubtitle}
                </p>
              </div>

              {loadingSoftware ? (
                <div className="py-6 flex items-center justify-center gap-2 text-xs text-[#2c595d] dark:text-teal-200/70">
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Loading plans...</span>
                </div>
              ) : availablePlans.length === 0 ? (
                <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-xl p-3">
                  {t.licensePage.noPlansAvailable}
                </p>
              ) : (
                <>
                  {/* Mobile- & Laptop-Friendly Plan Cards */}
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-[#062326] dark:text-teal-100 block">
                      {t.licensePage.selectPlanLabel}
                    </label>
                    <div
                      className={`grid grid-cols-1 gap-x-2.5 gap-y-4 pt-2.5 ${
                        availablePlans.length === 2
                          ? 'sm:grid-cols-2'
                          : availablePlans.length >= 3
                          ? 'sm:grid-cols-2 lg:grid-cols-3'
                          : ''
                      }`}
                    >
                      {availablePlans.map((plan) => {
                        const isSelected = selectedPlan?.id === plan.id;
                        const highlightMeta = getPlanHighlightMeta(plan.highlightTag);
                        const showStrikePrice = hasCompareAtPrice(plan);
                        return (
                          <button
                            key={plan.id}
                            type="button"
                            onClick={() => {
                              setSelectedPlanId(plan.id);
                              setRenewMsg(null);
                            }}
                            className={`text-left rounded-xl border-2 p-3.5 transition-all cursor-pointer relative ${
                              isSelected
                                ? `${highlightMeta ? highlightMeta.borderClass : 'border-[#0d9488] dark:border-[#10d9a0]'} bg-teal-50/80 dark:bg-[#0d272e] shadow-xs`
                                : highlightMeta
                                ? `${highlightMeta.borderClass} bg-[#f7fcfa] dark:bg-[#081a1f]`
                                : 'border-teal-900/15 dark:border-teal-500/20 bg-[#f7fcfa] dark:bg-[#081a1f] hover:border-teal-600/40'
                            }`}
                          >
                            {highlightMeta && (
                              <span
                                className={`absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${highlightMeta.ribbonClass}`}
                              >
                                {highlightMeta.labels[language]}
                              </span>
                            )}

                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-display text-sm font-bold text-[#062326] dark:text-white truncate">
                                  {plan.name}
                                </p>
                                <p className="font-mono text-[11px] text-[#2c595d] dark:text-teal-200/75 mt-0.5">
                                  {plan.durationDays === 0
                                    ? t.licensePage.lifetimeLabel
                                    : `${plan.durationDays} ${t.licensePage.daysUnit}`}
                                </p>
                              </div>
                              <span
                                className={`w-4 h-4 rounded-full border-2 shrink-0 mt-0.5 flex items-center justify-center ${
                                  isSelected
                                    ? 'border-[#0d9488] bg-[#0d9488] dark:border-[#10d9a0] dark:bg-[#10d9a0] text-white dark:text-slate-950'
                                    : 'border-teal-900/25 dark:border-teal-500/40'
                                }`}
                              >
                                {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                              </span>
                            </div>

                            <div className="flex items-baseline justify-between gap-2 mt-2.5 pt-2 border-t border-teal-900/10 dark:border-teal-500/15">
                              <div className="flex items-baseline gap-1.5 flex-wrap">
                                <span className="font-mono text-lg font-extrabold text-[#062326] dark:text-[#2ee6b8] tabular-nums">
                                  {renewalCurrencySymbol}{plan.price}
                                </span>
                                {showStrikePrice && (
                                  <span className="font-mono text-xs font-semibold text-slate-400 dark:text-teal-200/45 line-through tabular-nums">
                                    {renewalCurrencySymbol}{plan.compareAtPrice}
                                  </span>
                                )}
                              </div>
                              {(() => {
                                const badgeInfo = getPlanBadgeText(plan, language);
                                if (!badgeInfo) return null;
                                return (
                                  <span
                                    className={`text-[10px] font-bold px-2 py-0.5 rounded-md shrink-0 ${
                                      badgeInfo.isAutoDiscount
                                        ? 'bg-emerald-500/15 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                                        : 'bg-teal-600/15 text-teal-800 dark:bg-[#10d9a0]/20 dark:text-[#2ee6b8]'
                                    }`}
                                  >
                                    {badgeInfo.text}
                                  </span>
                                );
                              })()}
                            </div>

                            {(() => {
                              const lines = (plan.description || '')
                                .split('\n')
                                .map((l) => l.replace(/^[-•*✓✔]\s*/, '').trim())
                                .filter(Boolean);
                              if (lines.length === 0) return null;
                              return (
                                <ul className="mt-2 space-y-1">
                                  {lines.map((feat, fIdx) => (
                                    <li
                                      key={`${plan.id}-rf-${fIdx}`}
                                      className="flex items-start gap-1.5 text-[11px] text-[#1e4347] dark:text-slate-300 leading-snug"
                                    >
                                      <Check className="w-3 h-3 text-[#0d9488] dark:text-[#2ee6b8] shrink-0 mt-0.5 stroke-[2.5]" />
                                      <span>{feat}</span>
                                    </li>
                                  ))}
                                </ul>
                              );
                            })()}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Live Expiry Projection Box */}
                  {projectedStats && (
                    <div className="rounded-xl border border-teal-700/20 dark:border-[#10d9a0]/25 bg-[#e8f6f2] dark:bg-[#0a2328] p-3.5 sm:p-4 space-y-2 text-xs">
                      {projectedStats.isLifetimePlan ? (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#1e4347] dark:text-teal-100/80 font-medium">
                            {t.licensePage.newTotalLabel}
                          </span>
                          <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                            {t.licensePage.lifetimeLabel}
                          </span>
                        </div>
                      ) : (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="text-[#2c595d] dark:text-teal-200/75">
                              {t.licensePage.currentRemainingLabel}
                            </span>
                            <span className="font-mono font-semibold text-[#062326] dark:text-white tabular-nums">
                              {remainingMs > 0
                                ? `${projectedStats.currentDays} ${t.licensePage.daysUnit}`
                                : t.licensePage.startsTodayLabel}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="text-[#2c595d] dark:text-teal-200/75">
                              {t.licensePage.addedDurationLabel}
                            </span>
                            <span className="font-mono font-semibold text-teal-800 dark:text-[#2ee6b8] tabular-nums">
                              +{projectedStats.addedDays} {t.licensePage.daysUnit}
                            </span>
                          </div>
                          <div className="pt-2 border-t border-teal-900/10 dark:border-teal-500/20 flex flex-wrap items-center justify-between gap-1.5">
                            <span className="font-bold text-[#062326] dark:text-white">
                              {t.licensePage.newTotalLabel}
                            </span>
                            <span className="font-mono text-sm font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                              {projectedStats.totalDays} {t.licensePage.daysUnit} · {projectedStats.newExpiryDateStr}
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {/* Optional Coupon Code */}
                  <div className="space-y-1.5">
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Tag className="w-3.5 h-3.5 text-[#4e777b] dark:text-teal-200/50 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={couponInput}
                          onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                          placeholder={t.licensePage.couponPlaceholder}
                          disabled={Boolean(appliedCoupon)}
                          className="w-full h-10 pl-9 pr-3 rounded-xl border border-teal-900/20 dark:border-teal-500/25 bg-[#f7fcfa] dark:bg-[#081a1f] font-mono text-xs uppercase text-[#062326] dark:text-white disabled:opacity-60"
                        />
                      </div>
                      {appliedCoupon ? (
                        <button
                          type="button"
                          onClick={() => {
                            setAppliedCoupon(null);
                            setCouponInput('');
                            setCouponError(null);
                          }}
                          className="h-10 px-4 rounded-xl border border-teal-900/20 dark:border-teal-500/25 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/25 cursor-pointer shrink-0"
                        >
                          {t.licensePage.removeCouponBtn}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={applyingCoupon || !couponInput.trim()}
                          onClick={() => void handleApplyCoupon()}
                          className="h-10 px-4 rounded-xl bg-[#dff0ec] hover:bg-[#cde8e2] dark:bg-[#0e2a31] dark:hover:bg-[#133841] text-[#062326] dark:text-[#2ee6b8] text-xs font-bold disabled:opacity-50 cursor-pointer shrink-0"
                        >
                          {applyingCoupon ? '...' : t.licensePage.applyCouponBtn}
                        </button>
                      )}
                    </div>
                    {couponError && (
                      <p className="text-[11px] text-red-600 dark:text-red-400">{couponError}</p>
                    )}
                    {appliedCoupon && renewalDiscount > 0 && (
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                        {appliedCoupon.code}: −{renewalCurrencySymbol}{renewalDiscount}
                      </p>
                    )}
                  </div>

                  {/* Renewal Total Banner */}
                  <div className="rounded-xl bg-[#e3f3ef] dark:bg-[#0b2329] border border-teal-900/15 dark:border-teal-500/20 px-4 py-3 flex items-center justify-between">
                    <span className="text-xs sm:text-sm font-bold text-[#062326] dark:text-teal-100">
                      {t.licensePage.finalAmountLabel}
                    </span>
                    <div className="text-right font-mono tabular-nums">
                      {renewalDiscount > 0 && (
                        <span className="text-xs line-through text-[#4e777b] dark:text-teal-200/50 mr-2">
                          {renewalCurrencySymbol}{baseRenewalPrice}
                        </span>
                      )}
                      <span className="text-lg sm:text-xl font-extrabold text-[#062326] dark:text-white">
                        {renewalCurrencySymbol}{finalRenewalPrice}
                      </span>
                    </div>
                  </div>

                  {/* Renewal Payment Form */}
                  <form onSubmit={handleRenewSubmit} className="space-y-3.5">
                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-[#062326] dark:text-teal-100 block">
                        {t.details.paymentMethodLabel}
                      </label>
                      <div className="grid grid-cols-2 gap-2.5">
                        {paymentSettings.bkashEnabled && (
                          <button
                            type="button"
                            onClick={() => setRenewMethod('bkash')}
                            aria-label="bKash (Personal)"
                            aria-pressed={renewMethod === 'bkash'}
                            className={`relative h-12 rounded-xl border-2 px-3 flex items-center justify-center transition-all cursor-pointer ${
                              renewMethod === 'bkash'
                                ? 'border-[#E2136E] bg-pink-50/90 dark:bg-white shadow-xs ring-2 ring-pink-500/25'
                                : 'border-teal-900/15 dark:border-white/20 bg-white dark:bg-white/95 hover:border-pink-300'
                            }`}
                          >
                            <PaymentBrandLogo method="bkash" variant="selector" />
                            {renewMethod === 'bkash' && (
                              <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#E2136E] text-white flex items-center justify-center">
                                <Check className="w-2.5 h-2.5 stroke-[3]" />
                              </span>
                            )}
                          </button>
                        )}
                        {paymentSettings.nagadEnabled && (
                          <button
                            type="button"
                            onClick={() => setRenewMethod('nagad')}
                            aria-label="Nagad (Personal)"
                            aria-pressed={renewMethod === 'nagad'}
                            className={`relative h-12 rounded-xl border-2 px-3 flex items-center justify-center transition-all cursor-pointer ${
                              renewMethod === 'nagad'
                                ? 'border-[#F25C19] bg-orange-50/90 dark:bg-white shadow-xs ring-2 ring-orange-500/25'
                                : 'border-teal-900/15 dark:border-white/20 bg-white dark:bg-white/95 hover:border-orange-300'
                            }`}
                          >
                            <PaymentBrandLogo method="nagad" variant="selector" />
                            {renewMethod === 'nagad' && (
                              <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#F25C19] text-white flex items-center justify-center">
                                <Check className="w-2.5 h-2.5 stroke-[3]" />
                              </span>
                            )}
                          </button>
                        )}
                      </div>

                      {(() => {
                        const activeNumber =
                          renewMethod === 'bkash'
                            ? paymentSettings.bkashNumber
                            : paymentSettings.nagadNumber;
                        return (
                          <div className="rounded-xl border border-teal-900/15 dark:border-teal-500/20 bg-[#f7fcfa] dark:bg-[#081a1f] p-3 space-y-2">
                            <p className="text-[11px] text-[#2c595d] dark:text-teal-200/75 leading-relaxed">
                              <SendMoneyInstruction
                                language={language}
                                method={renewMethod}
                                formattedAmount={`${renewalCurrencySymbol}${finalRenewalPrice}`}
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
                                    setCopiedNum(`renew-${renewMethod}`);
                                    setTimeout(() => setCopiedNum(null), 2000);
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-[#dff0ec] dark:bg-[#0e2a31] text-[#062326] dark:text-[#2ee6b8] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                                >
                                  {copiedNum === `renew-${renewMethod}` ? (
                                    <Check className="w-3 h-3" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                  <span>
                                    {copiedNum === `renew-${renewMethod}`
                                      ? t.details.copied
                                      : t.details.copyNumber}
                                  </span>
                                </button>
                              </div>
                            ) : (
                              <p className="text-xs text-amber-700 dark:text-amber-400">
                                Payment number not set yet.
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

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="tel"
                        required
                        value={renewPhone}
                        onChange={(e) => setRenewPhone(e.target.value)}
                        placeholder={t.licensePage.senderPhonePlaceholder}
                        className="h-11 px-3.5 rounded-xl border border-teal-900/20 dark:border-teal-500/25 bg-[#f7fcfa] dark:bg-[#081a1f] font-mono text-xs sm:text-sm text-[#062326] dark:text-white"
                      />
                      <input
                        type="text"
                        required
                        value={renewTrx}
                        onChange={(e) => setRenewTrx(e.target.value.toUpperCase())}
                        placeholder={t.licensePage.trxPlaceholder}
                        className="h-11 px-3.5 rounded-xl border border-teal-900/20 dark:border-teal-500/25 bg-[#f7fcfa] dark:bg-[#081a1f] font-mono text-xs sm:text-sm uppercase text-[#062326] dark:text-white"
                      />
                    </div>

                    <div className="pt-1 flex flex-col items-center gap-2.5">
                      <div className="inline-flex items-center justify-center dark:bg-white/95 dark:px-3 dark:py-1 dark:rounded-lg">
                        <PaymentBrandLogo method={renewMethod} variant="indicator" />
                      </div>
                      <button
                        type="submit"
                        disabled={renewSubmitting || finalRenewalPrice <= 0}
                        className="w-full h-11 px-5 rounded-xl bg-[#0d9488] hover:bg-[#0f766e] text-white dark:bg-[#10d9a0] dark:hover:bg-[#0ec28f] dark:text-slate-950 font-bold text-sm transition-colors disabled:opacity-60 cursor-pointer"
                      >
                        {renewSubmitting ? t.licensePage.renewSubmitting : t.licensePage.renewSubmitBtn}
                      </button>
                    </div>
                  </form>

                  {renewMsg && (
                    <div
                      className={`rounded-xl p-3.5 text-xs font-medium space-y-2.5 ${
                        renewMsg.type === 'success'
                          ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/25'
                          : renewMsg.type === 'error'
                          ? 'bg-red-500/15 text-red-700 dark:text-red-300 border border-red-500/25'
                          : 'bg-teal-500/15 text-teal-800 dark:text-[#2ee6b8] border border-teal-500/25'
                      }`}
                    >
                      <p>{renewMsg.text}</p>
                      {pendingRenewal && (
                        <button
                          type="button"
                          onClick={() => void handleRecheckRenewalSms()}
                          disabled={recheckingSms}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0d9488] hover:bg-[#0f766e] text-white dark:bg-[#10d9a0] dark:text-slate-950 font-bold text-xs cursor-pointer disabled:opacity-60"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${recheckingSms ? 'animate-spin' : ''}`} />
                          <span>
                            {recheckingSms
                              ? t.licensePage.checkingSms
                              : t.licensePage.checkSmsAgainBtn}
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <Link
              to={`/software/${licenseDoc.softwareId}?buy=license`}
              className="text-xs font-semibold text-[#0d9488] dark:text-[#2ee6b8] hover:underline"
            >
              {showRenewSection ? t.licensePage.buyDifferentKey : t.licensePage.buyNewPlan} →
            </Link>
            <button
              type="button"
              onClick={() => void lookupLicense(licenseDoc.licenseKey)}
              className="text-xs font-mono text-[#2c595d] dark:text-teal-200/70 hover:text-[#062326] dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh Status</span>
            </button>
          </div>
        </section>
      )}
    </main>
  );
}
