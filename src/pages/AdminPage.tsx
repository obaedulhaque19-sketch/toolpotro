import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertCircle,
  Archive,
  ArrowDown,
  ArrowUp,
  Ban,
  BarChart3,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  Globe,
  History,
  KeyRound,
  Laptop,
  Link2,
  Lock,
  LogOut,
  Mail,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tag,
  Trash2,
  Unlock,
  Upload,
  UserPlus,
  Users,
  Video,
  Image as ImageIcon,
  FileArchive,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType, OWNER_EMAILS } from '../lib/firebase';
import { seedStarterCatalog } from '../lib/seedData';
import { useApp } from '../context/AppContext';
import { PlatformIcon } from '../components/PlatformIcon';
import { AdminReviewsTab } from '../components/AdminReviewsTab';
import { extractYouTubeVideoId } from '../utils/youtube';
import { optimizeImageToWebP } from '../utils/imageOptimize';
import {
  createInstallGuideStepId,
  isSafeInstallGuideImageUrl,
  MAX_INSTALL_GUIDE_STEPS,
  parseInstallGuideStepItems,
  sanitizeInstallGuideStepItems,
  serializeInstallGuideSteps,
} from '../utils/installGuide';
import {
  getDefaultPlanName,
  getPlanDiscountPercent,
  isValidPlanHighlightTag,
  PLAN_HIGHLIGHT_OPTIONS,
  PLAN_TIER_PRESETS,
} from '../utils/plans';
import type {
  AuditLogEntry,
  CouponCode,
  CouponScope,
  CurrencyCode,
  DiscountType,
  DownloadEvent,
  InstallGuideStepItem,
  InstallGuideStepMediaType,
  LicenseRecord,
  LicenseStatus,
  ModeratorRecord,
  PaymentOrder,
  PlanHighlightTag,
  SmsTransaction,
  SoftwareCategory,
  SoftwareFileType,
  SoftwareGuideVideo,
  SoftwareItem,
  SoftwarePlatform,
  SoftwarePricingMode,
  SubscriptionPlan,
} from '../types';

type AdminTab =
  | 'software'
  | 'payments'
  | 'coupons'
  | 'analytics'
  | 'heroBanner'
  | 'seoSettings'
  | 'licenses'
  | 'team'
  | 'reviews';

const DEFAULT_CONTACT_EMAIL = 'obaedulhaque19@gmail.com';
const DEFAULT_FACEBOOK_URL = 'https://www.facebook.com/toolpotro';

const EMPTY_SOFTWARE_FORM = {
  id: '',
  name: '',
  slug: '',
  tagline: '',
  description: '',
  category: 'desktop' as SoftwareCategory,
  platform: 'Windows' as SoftwarePlatform,
  fileType: '.exe' as SoftwareFileType,
  version: 'v1.0.0',
  fileSize: '12.0 MB',
  downloadUrl: '',
  thumbnailUrl: '/src/assets/images/app_preview_desktop_1794404736026.jpg',
  screenshots: [] as string[],
  installGuide: '',
  guideVideos: [] as SoftwareGuideVideo[],
  linkedSoftwareIds: [] as string[],
  shareLicenseAcrossLinked: false,
  licenseGroupId: '',
  syncLinksTwoWay: true,
  syncPricingAcrossLinked: true,
  price: 0,
  pricingMode: 'free' as SoftwarePricingMode,
  currency: 'BDT' as CurrencyCode,
  plans: [] as SubscriptionPlan[],
  generateLicenseKey: false,
  gracePeriodHours: 2,
  maxDevices: 1,
  maxTransfersPerMonth: 3,
  featured: false,
};

const EMPTY_COUPON_FORM = {
  code: '',
  discountType: 'percentage' as DiscountType,
  discountValue: 20,
  scope: 'all' as CouponScope,
  targetSoftwareIds: [] as string[],
  expiryDate: '2027-12-31',
  usageLimit: 100,
};

export function AdminPage() {
  const {
    t,
    user,
    isAdmin,
    isOwner,
    staffRole,
    authLoading,
    signInWithGoogle,
    signInWithEmail,
    logout,
  } = useApp();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AdminTab>('software');
  const [softwareList, setSoftwareList] = useState<SoftwareItem[]>([]);
  const [coupons, setCoupons] = useState<CouponCode[]>([]);
  const [events, setEvents] = useState<DownloadEvent[]>([]);
  const [seeding, setSeeding] = useState(false);

  // Payments, Licenses & SMS Sync State
  const [orders, setOrders] = useState<PaymentOrder[]>([]);
  const [licenses, setLicenses] = useState<LicenseRecord[]>([]);
  const [smsList, setSmsList] = useState<SmsTransaction[]>([]);
  const [orderFilter, setOrderFilter] = useState<'all' | LicenseStatus>('all');
  const [bkashNumber, setBkashNumber] = useState('');
  const [nagadNumber, setNagadNumber] = useState('');
  const [bkashEnabled, setBkashEnabled] = useState(true);
  const [nagadEnabled, setNagadEnabled] = useState(true);
  const [paymentNote, setPaymentNote] = useState('');
  const [defaultGraceHours, setDefaultGraceHours] = useState(2);
  const [paymentSaving, setPaymentSaving] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [webhookStatus, setWebhookStatus] = useState<{
    webhookSecretConfigured: boolean;
    firebaseAdminConfigured: boolean;
    lastFirestoreSyncError?: string | null;
    bufferedReceiptsCount: number;
    unsyncedCount: number;
  } | null>(null);
  const [syncingSms, setSyncingSms] = useState(false);
  const [syncSummary, setSyncSummary] = useState<string | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [pendingDeleteOrder, setPendingDeleteOrder] = useState<PaymentOrder | null>(null);
  const [deletingOrder, setDeletingOrder] = useState(false);

  // License Verify Tab State
  const [licenseSearch, setLicenseSearch] = useState('');
  const [licenseStatusFilter, setLicenseStatusFilter] = useState<
    'all' | LicenseStatus | 'expired'
  >('all');
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);
  const [copiedVerifyUrl, setCopiedVerifyUrl] = useState(false);
  const [clearingLicenseCache, setClearingLicenseCache] = useState(false);
  const [licenseActionBusyId, setLicenseActionBusyId] = useState<string | null>(null);
  const [licenseFeedback, setLicenseFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [editingLicense, setEditingLicense] = useState<LicenseRecord | null>(null);
  const [licenseEditForm, setLicenseEditForm] = useState({
    status: 'verified' as LicenseStatus,
    isLifetime: true,
    expiryDate: '',
    maxDevices: 1,
    maxTransfersPerMonth: 3,
  });
  const [savingLicenseEdit, setSavingLicenseEdit] = useState(false);

  // Owner-Only Team (Moderators) & Silent Audit Log State
  const [moderators, setModerators] = useState<ModeratorRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditFilter, setAuditFilter] = useState<'all' | 'unreviewed' | 'reviewed'>('all');
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [modForm, setModForm] = useState({ displayName: '', email: '', password: '' });
  const [modSubmitting, setModSubmitting] = useState(false);
  const [modFeedback, setModFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [resetPwUid, setResetPwUid] = useState<string | null>(null);
  const [resetPwValue, setResetPwValue] = useState('');
  const [busyModUid, setBusyModUid] = useState<string | null>(null);
  const [busyLogId, setBusyLogId] = useState<string | null>(null);

  // Software Modal State
  const [showSoftwareModal, setShowSoftwareModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [softwareForm, setSoftwareForm] = useState(EMPTY_SOFTWARE_FORM);
  const [guideStepsDraft, setGuideStepsDraft] = useState<InstallGuideStepItem[]>([]);
  const [stepImageUploadingId, setStepImageUploadingId] = useState<string | null>(null);
  const [stepImageError, setStepImageError] = useState<string | null>(null);
  const [savingSoftware, setSavingSoftware] = useState(false);
  const [packageUploadProgress, setPackageUploadProgress] = useState<number | null>(null);
  const [imageUploadProgress, setImageUploadProgress] = useState<number | null>(null);
  const [screenshotsUploading, setScreenshotsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [githubConfigured, setGithubConfigured] = useState<boolean | null>(null);

  // Hero Banner State
  const [heroBannerUrl, setHeroBannerUrl] = useState<string>('');
  const [heroBannerUploading, setHeroBannerUploading] = useState(false);
  const [heroBannerUploadProgress, setHeroBannerUploadProgress] = useState<number | null>(null);
  const [heroBannerSaving, setHeroBannerSaving] = useState(false);
  const [heroBannerSuccess, setHeroBannerSuccess] = useState(false);
  const [heroBannerError, setHeroBannerError] = useState<string | null>(null);

  // Track original & session-uploaded GitHub Release URLs for automatic orphan cleanup
  const originalSoftwareAssetsRef = useRef<string[]>([]);
  const sessionSoftwareUploadsRef = useRef<string[]>([]);
  const savedHeroBannerRef = useRef<string>('');
  const sessionHeroUploadsRef = useRef<string[]>([]);

  // SEO, Contact & Redirect Settings State
  const [contactEmail, setContactEmail] = useState<string>(DEFAULT_CONTACT_EMAIL);
  const [facebookUrl, setFacebookUrl] = useState<string>(DEFAULT_FACEBOOK_URL);
  const [contactSaving, setContactSaving] = useState(false);
  const [contactSuccess, setContactSuccess] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);
  const [slugRedirects, setSlugRedirects] = useState<Record<string, string>>({});

  useEffect(() => {
    fetch('/api/github/status')
      .then((r) => r.json())
      .then((d) => setGithubConfigured(Boolean(d.configured)))
      .catch(() => setGithubConfigured(false));
  }, []);

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  };

  const uploadToGitHubReleases = async (
    file: File,
    onProgress: (pct: number) => void
  ): Promise<string> => {
    if (!user) throw new Error('Not authenticated');
    const idToken = await user.getIdToken();

    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/github/upload');
      xhr.setRequestHeader('Authorization', `Bearer ${idToken}`);
      xhr.setRequestHeader('Content-Type', 'application/octet-stream');
      xhr.setRequestHeader('X-File-Name', file.name);

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      };

      xhr.onload = () => {
        try {
          const res = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300 && res.downloadUrl) {
            resolve(res.downloadUrl);
          } else {
            reject(new Error(res.error || `Upload failed (${xhr.status})`));
          }
        } catch {
          reject(new Error(`Upload failed (${xhr.status})`));
        }
      };

      xhr.onerror = () => reject(new Error('Network error during upload'));
      xhr.send(file);
    });
  };

  const getReferencedGitHubUrls = (excludeIds: string[] = [], excludeHero = false): Set<string> => {
    const excludeSet = new Set(excludeIds);
    const used = new Set<string>();
    for (const s of softwareList) {
      if (excludeSet.has(s.id)) continue;
      if (s.downloadUrl) used.add(s.downloadUrl.trim());
      if (s.thumbnailUrl) used.add(s.thumbnailUrl.trim());
      for (const sc of s.screenshots || []) {
        if (sc) used.add(sc.trim());
      }
      for (const st of s.installGuideSteps || []) {
        if (st?.mediaType === 'image' && st.imageUrl) {
          used.add(st.imageUrl.trim());
        }
      }
    }
    if (!excludeHero && savedHeroBannerRef.current) {
      used.add(savedHeroBannerRef.current.trim());
    }
    return used;
  };

  const deleteGitHubAssets = async (urls: string[]) => {
    if (!user || !isOwner) return;
    const uniqueGitHubUrls = Array.from(
      new Set(
        urls
          .map((u) => u.trim())
          .filter((u) => u.includes('github.com/'))
      )
    );
    if (uniqueGitHubUrls.length === 0) return;

    try {
      const idToken = await user.getIdToken();
      await fetch('/api/github/asset', {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ urls: uniqueGitHubUrls }),
      });
    } catch {
      // Non-fatal cleanup error; never block primary Firestore save/delete
    }
  };

  const invalidateServerLicenseCache = async (licenseKey?: string, clearAll = false) => {
    if (!user) return;
    try {
      const idToken = await user.getIdToken();
      await fetch('/api/license/cache-invalidate', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(clearAll ? { clearAll: true } : { licenseKey: licenseKey || '' }),
      });
    } catch {
      // Non-fatal: cache still refreshes automatically after TTL
    }
  };

  const toAuditJson = (obj: unknown): string | undefined => {
    if (!obj || typeof obj !== 'object') return undefined;
    try {
      const cleaned = JSON.stringify(obj, (key, val) => {
        if (key === 'createdAt' || key === 'updatedAt' || key === 'id') return undefined;
        return val;
      });
      if (!cleaned || cleaned === '{}') return undefined;
      return cleaned.slice(0, 195000);
    } catch {
      return undefined;
    }
  };

  // Silently appends immutable audit logs for moderator actions (owners only can read/review/restore)
  const logModeratorAction = async (entry: {
    action: string;
    targetType: AuditLogEntry['targetType'];
    targetId: string;
    targetLabel: string;
    before?: unknown;
    after?: unknown;
    note?: string;
  }) => {
    if (!user || staffRole !== 'moderator') return;
    try {
      const beforeJson = toAuditJson(entry.before);
      const afterJson = toAuditJson(entry.after);
      await addDoc(collection(db, 'auditLogs'), {
        action: entry.action.slice(0, 60),
        targetType: entry.targetType,
        targetId: String(entry.targetId || 'unknown').slice(0, 128),
        targetLabel: String(entry.targetLabel || entry.targetId || 'Item').slice(0, 160),
        actorUid: user.uid,
        actorEmail: (user.email || '').toLowerCase(),
        actorRole: 'moderator',
        ...(beforeJson ? { beforeJson } : {}),
        ...(afterJson ? { afterJson } : {}),
        ...(entry.note ? { note: entry.note.slice(0, 500) } : {}),
        reviewed: false,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Never disrupt primary workflow if audit write fails
    }
  };

  const handlePackageUpload = async (file: File) => {
    setUploadError(null);
    const detectedSize = formatBytes(file.size);
    const lowerName = file.name.toLowerCase();
    let detectedType: SoftwareFileType = softwareForm.fileType;
    if (lowerName.endsWith('.exe')) detectedType = '.exe';
    else if (lowerName.endsWith('.apk')) detectedType = '.apk';
    else if (lowerName.endsWith('.zip')) detectedType = '.zip';

    setSoftwareForm((prev) => ({
      ...prev,
      fileSize: detectedSize,
      fileType: detectedType,
    }));

    setPackageUploadProgress(0);
    try {
      const url = await uploadToGitHubReleases(file, setPackageUploadProgress);
      sessionSoftwareUploadsRef.current.push(url);
      setSoftwareForm((prev) => ({ ...prev, downloadUrl: url }));
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Package upload failed');
    } finally {
      setPackageUploadProgress(null);
    }
  };

  const handleThumbnailUpload = async (file: File) => {
    setUploadError(null);
    setImageUploadProgress(0);
    try {
      const optimized = await optimizeImageToWebP(file, { maxDimension: 512, quality: 0.85 });
      const url = await uploadToGitHubReleases(optimized, setImageUploadProgress);
      sessionSoftwareUploadsRef.current.push(url);
      setSoftwareForm((prev) => ({ ...prev, thumbnailUrl: url }));
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Image upload failed');
    } finally {
      setImageUploadProgress(null);
    }
  };

  const handleScreenshotsUpload = async (files: FileList) => {
    setUploadError(null);
    const remainingSlots = Math.max(0, 10 - softwareForm.screenshots.length);
    const selected = Array.from(files).slice(0, remainingSlots);
    if (selected.length === 0) return;

    setScreenshotsUploading(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of selected) {
        const optimized = await optimizeImageToWebP(file, { maxDimension: 1440, quality: 0.82 });
        const url = await uploadToGitHubReleases(optimized, () => {});
        sessionSoftwareUploadsRef.current.push(url);
        uploadedUrls.push(url);
      }
      setSoftwareForm((prev) => ({
        ...prev,
        screenshots: [...prev.screenshots, ...uploadedUrls].slice(0, 10),
      }));
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Screenshot upload failed');
    } finally {
      setScreenshotsUploading(false);
    }
  };

  const handleInstallStepImageUpload = async (stepId: string, file: File) => {
    setStepImageError(null);
    setStepImageUploadingId(stepId);
    try {
      const optimized = await optimizeImageToWebP(file, { maxDimension: 1440, quality: 0.82 });
      const url = await uploadToGitHubReleases(optimized, () => {});
      sessionSoftwareUploadsRef.current.push(url);
      setGuideStepsDraft((prev) =>
        prev.map((step) =>
          step.id === stepId ? { ...step, mediaType: 'image', imageUrl: url } : step
        )
      );
    } catch (err) {
      setStepImageError(err instanceof Error ? err.message : 'Step image upload failed');
    } finally {
      setStepImageUploadingId(null);
    }
  };

  // Coupon Modal State
  const [showCouponModal, setShowCouponModal] = useState(false);
  const [couponForm, setCouponForm] = useState(EMPTY_COUPON_FORM);
  const [savingCoupon, setSavingCoupon] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;

    const unsubSoftware = onSnapshot(
      collection(db, 'software'),
      (snap) => {
        setSoftwareList(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SoftwareItem, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'software')
    );

    const unsubCoupons = onSnapshot(
      collection(db, 'coupons'),
      (snap) => {
        setCoupons(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CouponCode, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'coupons')
    );

    const eventsQuery = query(collection(db, 'downloadEvents'), orderBy('createdAt', 'desc'));
    const unsubEvents = onSnapshot(
      eventsQuery,
      (snap) => {
        setEvents(
          snap.docs.slice(0, 50).map((d) => ({
            id: d.id,
            ...(d.data() as Omit<DownloadEvent, 'id'>),
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'downloadEvents')
    );

    const unsubHero = onSnapshot(
      doc(db, 'settings', 'hero'),
      (snap) => {
        if (snap.exists() && snap.data()?.heroImageUrl) {
          const savedUrl = String(snap.data().heroImageUrl).trim();
          savedHeroBannerRef.current = savedUrl;
          setHeroBannerUrl(savedUrl);
        } else {
          savedHeroBannerRef.current = '';
          setHeroBannerUrl('');
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'settings/hero')
    );

    const unsubContact = onSnapshot(
      doc(db, 'settings', 'contact'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setContactEmail(
            typeof data?.contactEmail === 'string' && data.contactEmail.trim()
              ? data.contactEmail
              : DEFAULT_CONTACT_EMAIL
          );
          setFacebookUrl(
            typeof data?.facebookUrl === 'string' && data.facebookUrl.trim()
              ? data.facebookUrl
              : DEFAULT_FACEBOOK_URL
          );
        }
      },
      () => {}
    );

    const unsubRedirects = onSnapshot(
      doc(db, 'settings', 'redirects'),
      (snap) => {
        if (snap.exists() && snap.data()?.redirects && typeof snap.data().redirects === 'object') {
          setSlugRedirects(snap.data().redirects as Record<string, string>);
        } else {
          setSlugRedirects({});
        }
      },
      () => {}
    );

    const unsubPaymentSettings = onSnapshot(
      doc(db, 'settings', 'payment'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setBkashNumber(typeof d?.bkashNumber === 'string' ? d.bkashNumber : '');
          setNagadNumber(typeof d?.nagadNumber === 'string' ? d.nagadNumber : '');
          setBkashEnabled(d?.bkashEnabled !== false);
          setNagadEnabled(d?.nagadEnabled !== false);
          setPaymentNote(typeof d?.paymentNote === 'string' ? d.paymentNote : '');
          setDefaultGraceHours(Number(d?.defaultGraceHours ?? 2));
        }
      },
      () => {}
    );

    const ordersQuery = query(collection(db, 'orders'), orderBy('createdAt', 'desc'));
    const unsubOrders = onSnapshot(
      ordersQuery,
      (snap) => {
        setOrders(
          snap.docs.slice(0, 150).map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PaymentOrder, 'id'>),
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    const licensesQuery = query(collection(db, 'licenses'), orderBy('createdAt', 'desc'));
    const unsubLicenses = onSnapshot(
      licensesQuery,
      (snap) => {
        setLicenses(
          snap.docs.slice(0, 150).map((d) => ({
            id: d.id,
            ...(d.data() as Omit<LicenseRecord, 'id'>),
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'licenses')
    );

    const smsQuery = query(collection(db, 'smsTransactions'), orderBy('receivedAtMs', 'desc'));
    const unsubSms = onSnapshot(
      smsQuery,
      (snap) => {
        setSmsList(
          snap.docs.slice(0, 150).map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SmsTransaction, 'id'>),
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'smsTransactions')
    );

    let unsubAdmins: (() => void) | null = null;
    let unsubAuditLogs: (() => void) | null = null;

    if (isOwner) {
      unsubAdmins = onSnapshot(
        collection(db, 'admins'),
        (snap) => {
          setModerators(
            snap.docs.map((d) => ({
              uid: d.id,
              ...(d.data() as Omit<ModeratorRecord, 'uid'>),
            }))
          );
        },
        () => {}
      );

      const logsQuery = query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'));
      unsubAuditLogs = onSnapshot(
        logsQuery,
        (snap) => {
          setAuditLogs(
            snap.docs.slice(0, 100).map((d) => ({
              id: d.id,
              ...(d.data() as Omit<AuditLogEntry, 'id'>),
            }))
          );
        },
        () => {}
      );
    } else {
      setModerators([]);
      setAuditLogs([]);
      setActiveTab((prev) =>
        prev === 'heroBanner' || prev === 'seoSettings' || prev === 'team' ? 'software' : prev
      );
    }

    return () => {
      unsubSoftware();
      unsubCoupons();
      unsubEvents();
      unsubHero();
      unsubContact();
      unsubRedirects();
      unsubPaymentSettings();
      unsubOrders();
      unsubLicenses();
      unsubSms();
      if (unsubAdmins) unsubAdmins();
      if (unsubAuditLogs) unsubAuditLogs();
    };
  }, [isAdmin, isOwner]);

  const loadWebhookStatus = useCallback(async () => {
    if (!user || !isAdmin) return;
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/payments/webhook-status', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (resp.ok) {
        const data = (await resp.json()) as {
          webhookSecretConfigured: boolean;
          firebaseAdminConfigured: boolean;
          lastFirestoreSyncError?: string | null;
          bufferedReceiptsCount: number;
          unsyncedCount: number;
        };
        setWebhookStatus(data);
      }
    } catch {
      // Ignore network hiccup
    }
  }, [user, isAdmin]);

  const normalizeBdPhone = (phone: string) => {
    const digits = String(phone || '').replace(/\D/g, '');
    if (digits.startsWith('880') && digits.length === 13) return digits.slice(2);
    if (digits.startsWith('1') && digits.length === 10) return `0${digits}`;
    return digits;
  };

  const syncSmsQueueAndMatch = useCallback(async () => {
    if (!user || !isAdmin || syncingSms) return;
    setSyncingSms(true);
    setSyncSummary(null);

    try {
      const idToken = await user.getIdToken();
      const queueResp = await fetch('/api/payments/sms-queue', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!queueResp.ok) {
        setSyncingSms(false);
        return;
      }

      const queueJson = (await queueResp.json()) as {
        receipts?: Array<{
          trxId: string;
          provider: 'bkash' | 'nagad';
          sender?: string;
          amount: number;
          senderPhone?: string;
          rawMessage?: string;
          receivedAtMs: number;
          matchedOrderId?: string;
          matchedLicenseKey?: string;
          status: 'unused' | 'matched' | 'ignored';
          syncedToFirestore?: boolean;
        }>;
      };

      const incomingReceipts = queueJson.receipts || [];
      const existingSmsMap = new Map(smsList.map((s) => [s.trxId.toUpperCase(), s]));
      const syncedTrxIds: string[] = [];
      let newSmsCount = 0;

      // 1. Write new buffered SMS receipts into Firestore smsTransactions
      for (const r of incomingReceipts) {
        const upperTrx = r.trxId.toUpperCase().trim();
        const cleanTrx = upperTrx.replace(/[^A-Z0-9_-]/g, '_');
        if (!cleanTrx) continue;
        const existing = existingSmsMap.get(upperTrx);
        if (!existing) {
          await setDoc(doc(db, 'smsTransactions', cleanTrx), {
            trxId: upperTrx,
            provider: r.provider,
            sender: r.sender || r.provider,
            amount: Number(r.amount) || 0,
            senderPhone: r.senderPhone || '',
            rawMessage: (r.rawMessage || '').slice(0, 1000),
            receivedAtMs: Math.floor(r.receivedAtMs || Date.now()),
            matchedOrderId: r.matchedOrderId || '',
            matchedLicenseKey: r.matchedLicenseKey || '',
            status: r.status || 'unused',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          newSmsCount += 1;
        }
        if (!r.syncedToFirestore) {
          syncedTrxIds.push(r.trxId);
        }
      }

      if (syncedTrxIds.length > 0) {
        await fetch('/api/payments/sms-queue/ack', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${idToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ trxIds: syncedTrxIds }),
        });
      }

      // 2. Build unified SMS map without letting buffered 'unused' entries overwrite authoritative Firestore 'matched'/'ignored' status
      type UnifiedSms = {
        trxId: string;
        provider: 'bkash' | 'nagad';
        senderPhone: string;
        amount: number;
        status: 'unused' | 'matched' | 'ignored';
        matchedOrderId?: string;
        matchedLicenseKey?: string;
      };
      const combinedSms = new Map<string, UnifiedSms>();
      for (const s of smsList) {
        const key = s.trxId.toUpperCase().trim();
        combinedSms.set(key, {
          trxId: key,
          provider: s.provider,
          senderPhone: s.senderPhone || '',
          amount: Number(s.amount),
          status: s.status,
          matchedOrderId: s.matchedOrderId,
          matchedLicenseKey: s.matchedLicenseKey,
        });
      }
      for (const r of incomingReceipts) {
        const key = r.trxId.toUpperCase().trim();
        const prev = combinedSms.get(key);
        if (!prev || (prev.status === 'unused' && r.status === 'matched')) {
          combinedSms.set(key, {
            trxId: key,
            provider: r.provider,
            senderPhone: r.senderPhone || '',
            amount: Number(r.amount),
            status: r.status || 'unused',
            matchedOrderId: r.matchedOrderId,
            matchedLicenseKey: r.matchedLicenseKey,
          });
        }
      }

      // Track every TrxID already claimed by any matched SMS or verified order/license
      const claimedTrxToOrder = new Map<string, string>();
      for (const sms of combinedSms.values()) {
        if (sms.status === 'matched' && sms.matchedOrderId) {
          claimedTrxToOrder.set(sms.trxId, sms.matchedOrderId);
        }
      }
      for (const o of orders) {
        if (o.status === 'verified' && o.trxId) {
          claimedTrxToOrder.set(o.trxId.toUpperCase().trim(), o.orderId);
        }
      }
      for (const l of licenses) {
        if (l.status === 'verified') {
          if (l.trxId) claimedTrxToOrder.set(l.trxId.toUpperCase().trim(), l.orderId);
          if (l.resubmittedTrxId) {
            claimedTrxToOrder.set(l.resubmittedTrxId.toUpperCase().trim(), l.orderId);
          }
        }
      }

      const licenseByOrderId = new Map(licenses.map((l) => [l.orderId, l]));
      let autoMatchedCount = 0;

      for (const ord of orders) {
        if (ord.status !== 'provisional' && ord.status !== 'payment_required') continue;
        const lic = licenseByOrderId.get(ord.orderId);
        const primaryTrx = ord.trxId.toUpperCase().trim();
        const resubmittedTrx = (lic?.resubmittedTrxId || '').toUpperCase().trim();
        const smsCandidate =
          (resubmittedTrx ? combinedSms.get(resubmittedTrx) : undefined) ||
          combinedSms.get(primaryTrx);

        if (!smsCandidate || smsCandidate.status === 'ignored') continue;

        // Anti-duplicate / anti-reuse check
        const isMatchedToThisOrder =
          smsCandidate.status === 'matched' &&
          (smsCandidate.matchedOrderId === ord.orderId ||
            (lic && smsCandidate.matchedLicenseKey === lic.licenseKey));
        if (smsCandidate.status !== 'unused' && !isMatchedToThisOrder) continue;

        const existingClaim = claimedTrxToOrder.get(smsCandidate.trxId);
        if (existingClaim && existingClaim !== ord.orderId) continue;

        // Strict 4-field check: provider + senderPhone + trxId + amount (>=)
        const isResubmitted = Boolean(resubmittedTrx && smsCandidate.trxId === resubmittedTrx);
        const expectedProvider = isResubmitted
          ? lic?.resubmittedPaymentMethod || ord.paymentMethod
          : ord.paymentMethod;
        const expectedPhone = normalizeBdPhone(
          (isResubmitted ? lic?.resubmittedPhone || ord.senderPhone : ord.senderPhone) || ''
        );
        const smsPhone = normalizeBdPhone(smsCandidate.senderPhone || '');

        if (!expectedProvider || smsCandidate.provider !== expectedProvider) continue;
        if (!expectedPhone || expectedPhone.length < 6 || !smsPhone || expectedPhone !== smsPhone) {
          continue;
        }
        if (Number(smsCandidate.amount) + 0.0001 < Number(ord.amount)) continue;

        const batch = writeBatch(db);
        batch.update(doc(db, 'orders', ord.orderId), {
          status: 'verified',
          updatedAt: serverTimestamp(),
        });
        if (lic) {
          batch.update(doc(db, 'licenses', lic.licenseKey), {
            status: 'verified',
            updatedAt: serverTimestamp(),
          });
        }
        const safeSmsId = smsCandidate.trxId.replace(/[^A-Z0-9_-]/g, '_');
        batch.update(doc(db, 'smsTransactions', safeSmsId), {
          status: 'matched',
          matchedOrderId: ord.orderId,
          matchedLicenseKey: lic?.licenseKey || '',
          updatedAt: serverTimestamp(),
        });
        await batch.commit();

        // Mark claimed immediately in memory so another order in the same batch cannot reuse it
        smsCandidate.status = 'matched';
        smsCandidate.matchedOrderId = ord.orderId;
        smsCandidate.matchedLicenseKey = lic?.licenseKey || '';
        claimedTrxToOrder.set(smsCandidate.trxId, ord.orderId);
        autoMatchedCount += 1;
      }

      await loadWebhookStatus();
      setSyncSummary(
        `Synced ${newSmsCount} new SMS · Auto-verified ${autoMatchedCount} order(s).`
      );
    } catch {
      setSyncSummary('Sync completed with partial errors.');
    } finally {
      setSyncingSms(false);
    }
  }, [user, isAdmin, syncingSms, smsList, orders, licenses, loadWebhookStatus]);

  useEffect(() => {
    if (isAdmin) {
      void loadWebhookStatus();
    }
  }, [isAdmin, loadWebhookStatus]);

  const stats = useMemo(() => {
    const totalDownloads = softwareList.reduce((acc, s) => acc + (s.downloadsCount || 0), 0);
    const activePackages = softwareList.filter((s) => s.status === 'active').length;
    const activeCoupons = coupons.filter((c) => c.active).length;
    return {
      totalDownloads,
      activePackages,
      activeCoupons,
      recentEvents: events.length,
    };
  }, [softwareList, coupons, events]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed');
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      await signInWithEmail(email, password);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Email Sign-In failed');
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await seedStarterCatalog();
    } finally {
      setSeeding(false);
    }
  };

  const openAddSoftware = () => {
    setUploadError(null);
    setEditingId(null);
    originalSoftwareAssetsRef.current = [];
    sessionSoftwareUploadsRef.current = [];
    setSoftwareForm(EMPTY_SOFTWARE_FORM);
    setGuideStepsDraft([]);
    setStepImageUploadingId(null);
    setStepImageError(null);
    setShowSoftwareModal(true);
  };

  const openEditSoftware = (item: SoftwareItem) => {
    setUploadError(null);
    setEditingId(item.id);
    originalSoftwareAssetsRef.current = [
      item.downloadUrl,
      item.thumbnailUrl || '',
      ...(item.screenshots || []),
      ...(item.installGuideSteps || []).map((st) =>
        st?.mediaType === 'image' ? st.imageUrl || '' : ''
      ),
    ]
      .map((u) => u.trim())
      .filter(Boolean);
    sessionSoftwareUploadsRef.current = [];
    const inferredMode: SoftwarePricingMode =
      item.pricingMode ||
      (item.price > 0 || (item.plans?.length ?? 0) > 0 ? 'paid_download' : 'free');
    setSoftwareForm({
      id: item.id,
      name: item.name,
      slug: item.slug,
      tagline: item.tagline,
      description: item.description,
      category: item.category,
      platform: item.platform,
      fileType: item.fileType,
      version: item.version,
      fileSize: item.fileSize,
      downloadUrl: item.downloadUrl,
      thumbnailUrl: item.thumbnailUrl || '',
      screenshots: item.screenshots || [],
      installGuide: item.installGuide || '',
      guideVideos: item.guideVideos || [],
      linkedSoftwareIds: item.linkedSoftwareIds || [],
      shareLicenseAcrossLinked: Boolean(item.licenseGroupId && item.licenseGroupId.trim()),
      licenseGroupId: item.licenseGroupId || '',
      syncLinksTwoWay: true,
      syncPricingAcrossLinked: true,
      price: item.price,
      pricingMode: inferredMode,
      currency: item.currency || 'USD',
      plans: item.plans || [],
      generateLicenseKey: Boolean(item.generateLicenseKey ?? inferredMode !== 'free'),
      gracePeriodHours: typeof item.gracePeriodHours === 'number' ? item.gracePeriodHours : 2,
      maxDevices: typeof item.maxDevices === 'number' ? item.maxDevices : 1,
      maxTransfersPerMonth:
        typeof item.maxTransfersPerMonth === 'number' ? item.maxTransfersPerMonth : 3,
      featured: item.featured,
    });
    setGuideStepsDraft(parseInstallGuideStepItems(item));
    setStepImageUploadingId(null);
    setStepImageError(null);
    setShowSoftwareModal(true);
  };

  const closeSoftwareModal = () => {
    const referenced = getReferencedGitHubUrls([], false);
    const canceledOrphans = sessionSoftwareUploadsRef.current.filter(
      (url) => !referenced.has(url.trim())
    );
    if (canceledOrphans.length > 0) {
      void deleteGitHubAssets(canceledOrphans);
    }
    sessionSoftwareUploadsRef.current = [];
    originalSoftwareAssetsRef.current = [];
    setShowSoftwareModal(false);
  };

  const cleanSlugPreview = useMemo(() => {
    return (
      softwareForm.slug
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, '-')
        .toLowerCase()
        .replace(/^-+|-+$/g, '') ||
      softwareForm.name
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, '-')
        .toLowerCase()
        .replace(/^-+|-+$/g, '')
    );
  }, [softwareForm.slug, softwareForm.name]);

  const seoAudit = useMemo(() => {
    const name = softwareForm.name.trim();
    const slug = cleanSlugPreview;
    const tagline = softwareForm.tagline.trim();
    const desc = softwareForm.description.trim();
    const titlePreview = name ? `${name} (${softwareForm.version.trim() || 'v1.0'}) — Toolpotro` : 'Toolpotro Software';
    const keywords = name
      .toLowerCase()
      .split(/[\s_-]+/)
      .filter((w) => w.length >= 3);

    const checks = [
      {
        label: `SEO Title length (${titlePreview.length} chars, ideal 30–65)`,
        ok: titlePreview.length >= 25 && titlePreview.length <= 70 && name.length >= 3,
        points: 15,
      },
      {
        label: 'Clean keyword-friendly URL Slug (3–60 chars)',
        ok: slug.length >= 3 && slug.length <= 60 && /^[a-z0-9][a-z0-9_-]*$/.test(slug),
        points: 15,
      },
      {
        label: `Tagline / Meta Description (${tagline.length} chars, ideal 45–160)`,
        ok: tagline.length >= 45 && tagline.length <= 165,
        points: 20,
      },
      {
        label: `Full Description depth (${desc.length} chars, recommended 120+)`,
        ok: desc.length >= 120,
        points: 20,
      },
      {
        label: 'Main keyword present in Slug, Tagline, or Description',
        ok:
          keywords.length > 0 &&
          keywords.some(
            (kw) =>
              slug.includes(kw) ||
              tagline.toLowerCase().includes(kw) ||
              desc.toLowerCase().includes(kw)
          ),
        points: 15,
      },
      {
        label: 'Custom App Logo & Screenshots uploaded',
        ok:
          Boolean(softwareForm.thumbnailUrl.trim()) &&
          !softwareForm.thumbnailUrl.includes('app_preview_desktop_1794404736026.jpg'),
        points: 15,
      },
    ];

    const score = checks.reduce((sum, c) => sum + (c.ok ? c.points : 0), 0);
    return { score, titlePreview, checks };
  }, [softwareForm, cleanSlugPreview]);

  const handleSaveSoftware = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    const cleanSlug = cleanSlugPreview;
    if (!cleanSlug) {
      setUploadError('Please enter a valid Name or Slug (letters, numbers, hyphens).');
      return;
    }

    if (editingId && cleanSlug !== editingId && softwareList.some((s) => s.id === cleanSlug)) {
      setUploadError(`Slug "${cleanSlug}" is already used by another software item.`);
      return;
    }

    if (!editingId && softwareList.some((s) => s.id === cleanSlug)) {
      setUploadError(`Slug "${cleanSlug}" already exists. Please use a unique Slug (ID).`);
      return;
    }

    setSavingSoftware(true);
    const docId = cleanSlug;

    const cleanPlans = softwareForm.plans
      .filter((p) => p.name.trim().length > 0)
      .slice(0, 8)
      .map((p, idx) => {
        const rawCompare = Number(p.compareAtPrice);
        const hasCompare = Number.isFinite(rawCompare) && rawCompare > 0;
        const cleanTag: PlanHighlightTag = isValidPlanHighlightTag(p.highlightTag)
          ? p.highlightTag
          : '';
        const cleaned: SubscriptionPlan = {
          id: (p.id || `plan_${idx + 1}`).trim().slice(0, 60),
          name: p.name.trim().slice(0, 80),
          durationDays: Math.max(0, Math.floor(Number(p.durationDays) || 0)),
          price: Math.min(1000000, Math.max(0, Number(p.price) || 0)),
          badge: (p.badge || '').trim().slice(0, 30),
          description: (p.description || '').trim().slice(0, 600),
        };
        if (hasCompare) cleaned.compareAtPrice = Math.min(1000000, Math.max(0, rawCompare));
        if (cleanTag) cleaned.highlightTag = cleanTag;
        return cleaned;
      });

    const cleanGuideVideos: SoftwareGuideVideo[] = softwareForm.guideVideos
      .map((v, idx) => ({
        id: (v.id || `vid_${Date.now()}_${idx + 1}`).trim().slice(0, 80),
        title: v.title.trim().slice(0, 200),
        embedInput: v.embedInput.trim().slice(0, 1500),
        description: (v.description || '').trim().slice(0, 500),
      }))
      .filter((v) => v.title.length > 0 && v.embedInput.length >= 5)
      .slice(0, 25);

    const cleanInstallGuideSteps = sanitizeInstallGuideStepItems(guideStepsDraft);
    const legacyInstallGuide = serializeInstallGuideSteps(
      cleanInstallGuideSteps.map((s) => s.text)
    );

    const cleanLinkedIds = Array.from(
      new Set(
        softwareForm.linkedSoftwareIds
          .map((lid) => lid.trim())
          .filter((lid) => lid && lid !== docId && lid !== editingId)
      )
    ).slice(0, 10);

    const cleanLicenseGroupId = softwareForm.shareLicenseAcrossLinked
      ? (
          softwareForm.licenseGroupId
            .trim()
            .replace(/[^a-zA-Z0-9_-]/g, '-')
            .toLowerCase()
            .replace(/^-+|-+$/g, '') || cleanSlug
        ).slice(0, 80)
      : '';

    const pricingFields = {
      price:
        softwareForm.pricingMode === 'free'
          ? 0
          : cleanPlans.length > 0
          ? Math.min(1000000, Math.max(0, Number(cleanPlans[0].price) || 0))
          : Math.min(1000000, Math.max(0, Number(softwareForm.price) || 0)),
      pricingMode: softwareForm.pricingMode,
      currency: softwareForm.currency,
      plans: softwareForm.pricingMode === 'free' ? [] : cleanPlans,
      generateLicenseKey:
        softwareForm.pricingMode === 'free' ? false : Boolean(softwareForm.generateLicenseKey),
      gracePeriodHours: Math.max(0, Math.min(168, Number(softwareForm.gracePeriodHours) || 0)),
      maxDevices: Math.max(1, Math.min(50, Math.floor(Number(softwareForm.maxDevices) || 1))),
      maxTransfersPerMonth: Math.max(
        0,
        Math.min(100, Math.floor(Number(softwareForm.maxTransfersPerMonth ?? 3) || 0))
      ),
    };

    // Pre-flight validation mirroring firestore.rules `isValidSoftware` so any exact culprit is shown immediately
    const trimmedName = softwareForm.name.trim();
    const trimmedTagline = softwareForm.tagline.trim();
    const trimmedDescription = softwareForm.description.trim();
    const trimmedVersion = softwareForm.version.trim();
    const trimmedFileSize = softwareForm.fileSize.trim();
    const trimmedDownloadUrl = softwareForm.downloadUrl.trim();
    const trimmedThumbUrl = softwareForm.thumbnailUrl.trim();

    const validationIssues: string[] = [];
    if (trimmedName.length < 1 || trimmedName.length > 120) {
      validationIssues.push(`Name length must be 1-120 chars (now ${trimmedName.length}).`);
    }
    if (!/^[a-zA-Z0-9_-]+$/.test(cleanSlug) || cleanSlug.length > 120) {
      validationIssues.push(`Slug must be 1-120 letters/numbers/hyphens/underscores (now "${cleanSlug}").`);
    }
    if (trimmedTagline.length < 1 || trimmedTagline.length > 200) {
      validationIssues.push(`Tagline length must be 1-200 chars (now ${trimmedTagline.length}).`);
    }
    if (trimmedDescription.length < 1 || trimmedDescription.length > 4000) {
      validationIssues.push(`Description length must be 1-4000 chars (now ${trimmedDescription.length}).`);
    }
    if (trimmedVersion.length < 1 || trimmedVersion.length > 40) {
      validationIssues.push(`Version length must be 1-40 chars (now ${trimmedVersion.length}).`);
    }
    if (trimmedFileSize.length < 1 || trimmedFileSize.length > 40) {
      validationIssues.push(`File Size length must be 1-40 chars (now ${trimmedFileSize.length}).`);
    }
    if (trimmedDownloadUrl.length < 1 || trimmedDownloadUrl.length > 1000) {
      validationIssues.push(`Download URL length must be 1-1000 chars (now ${trimmedDownloadUrl.length}).`);
    }
    if (trimmedThumbUrl.length > 1000) {
      validationIssues.push(`Thumbnail URL must be <= 1000 chars (now ${trimmedThumbUrl.length}).`);
    }
    if (softwareForm.screenshots.length > 10) {
      validationIssues.push(`Screenshots max 10 (now ${softwareForm.screenshots.length}).`);
    }
    if (legacyInstallGuide.length > 4000) {
      validationIssues.push(`Install Guide text backup must be <= 4000 chars (now ${legacyInstallGuide.length}).`);
    }
    cleanInstallGuideSteps.forEach((st, idx) => {
      if (!st.id || st.id.length > 80) {
        validationIssues.push(`Install Step ${idx + 1} has an invalid ID length (${st.id.length}).`);
      }
      if (st.text.length > 2000) {
        validationIssues.push(`Install Step ${idx + 1} text must be <= 2000 chars.`);
      }
      if (st.imageUrl && st.imageUrl.length > 1500) {
        validationIssues.push(`Install Step ${idx + 1} image URL must be <= 1500 chars.`);
      }
      if (st.videoEmbed && st.videoEmbed.length > 1500) {
        validationIssues.push(`Install Step ${idx + 1} video embed must be <= 1500 chars.`);
      }
    });
    cleanGuideVideos.forEach((v, idx) => {
      if (!v.id || v.id.length > 80) {
        validationIssues.push(`Guide Video ${idx + 1} has an invalid ID length (${v.id.length}).`);
      }
      if (v.title.length < 1 || v.title.length > 200) {
        validationIssues.push(`Guide Video ${idx + 1} title must be 1-200 chars.`);
      }
      if (v.embedInput.length < 5 || v.embedInput.length > 1500) {
        validationIssues.push(`Guide Video ${idx + 1} embed code must be 5-1500 chars.`);
      }
      if ((v.description || '').length > 500) {
        validationIssues.push(`Guide Video ${idx + 1} description must be <= 500 chars.`);
      }
    });
    if (validationIssues.length > 0) {
      setSavingSoftware(false);
      setUploadError(`Cannot save — please fix: ${validationIssues.join(' ')}`);
      return;
    }

    try {
      const previousLinkedIds = editingId
        ? softwareList.find((s) => s.id === editingId)?.linkedSoftwareIds || []
        : [];

      if (editingId && cleanSlug === editingId) {
        await updateDoc(doc(db, 'software', docId), {
          name: softwareForm.name.trim(),
          slug: cleanSlug,
          tagline: softwareForm.tagline.trim(),
          description: softwareForm.description.trim(),
          category: softwareForm.category,
          platform: softwareForm.platform,
          fileType: softwareForm.fileType,
          version: softwareForm.version.trim(),
          fileSize: softwareForm.fileSize.trim(),
          downloadUrl: softwareForm.downloadUrl.trim(),
          thumbnailUrl: softwareForm.thumbnailUrl.trim(),
          screenshots: softwareForm.screenshots,
          installGuide: legacyInstallGuide,
          installGuideSteps: cleanInstallGuideSteps,
          guideVideos: cleanGuideVideos,
          linkedSoftwareIds: cleanLinkedIds,
          licenseGroupId: cleanLicenseGroupId,
          ...pricingFields,
          featured: Boolean(softwareForm.featured),
          updatedAt: serverTimestamp(),
        });
      } else if (editingId && cleanSlug !== editingId) {
        const existingItem = softwareList.find((s) => s.id === editingId);
        await setDoc(doc(db, 'software', cleanSlug), {
          name: softwareForm.name.trim(),
          slug: cleanSlug,
          tagline: softwareForm.tagline.trim(),
          description: softwareForm.description.trim(),
          category: softwareForm.category,
          platform: softwareForm.platform,
          fileType: softwareForm.fileType,
          version: softwareForm.version.trim(),
          fileSize: softwareForm.fileSize.trim(),
          downloadUrl: softwareForm.downloadUrl.trim(),
          thumbnailUrl: softwareForm.thumbnailUrl.trim(),
          screenshots: softwareForm.screenshots,
          installGuide: legacyInstallGuide,
          installGuideSteps: cleanInstallGuideSteps,
          guideVideos: cleanGuideVideos,
          linkedSoftwareIds: cleanLinkedIds,
          licenseGroupId: cleanLicenseGroupId,
          ...pricingFields,
          downloadsCount: existingItem?.downloadsCount ?? 0,
          status: existingItem?.status ?? 'active',
          featured: Boolean(softwareForm.featured),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        // Preserve old links via 301 redirect map without deleting shared GitHub Release files
        const nextRedirects: Record<string, string> = {};
        for (const [oldKey, targetVal] of Object.entries(slugRedirects)) {
          nextRedirects[oldKey] = targetVal === editingId ? cleanSlug : targetVal;
        }
        nextRedirects[editingId] = cleanSlug;
        delete nextRedirects[cleanSlug];

        await setDoc(
          doc(db, 'settings', 'redirects'),
          {
            redirects: nextRedirects,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );

        // Update any coupons targeting the old software ID
        for (const coupon of coupons) {
          if (coupon.targetSoftwareIds?.includes(editingId)) {
            const nextTargets = coupon.targetSoftwareIds.map((tid) =>
              tid === editingId ? cleanSlug : tid
            );
            await updateDoc(doc(db, 'coupons', coupon.id), {
              targetSoftwareIds: Array.from(new Set(nextTargets)),
              updatedAt: serverTimestamp(),
            });
          }
        }

        await deleteDoc(doc(db, 'software', editingId));
      } else {
        await setDoc(doc(db, 'software', docId), {
          name: softwareForm.name.trim(),
          slug: cleanSlug,
          tagline: softwareForm.tagline.trim(),
          description: softwareForm.description.trim(),
          category: softwareForm.category,
          platform: softwareForm.platform,
          fileType: softwareForm.fileType,
          version: softwareForm.version.trim(),
          fileSize: softwareForm.fileSize.trim(),
          downloadUrl: softwareForm.downloadUrl.trim(),
          thumbnailUrl: softwareForm.thumbnailUrl.trim(),
          screenshots: softwareForm.screenshots,
          installGuide: legacyInstallGuide,
          installGuideSteps: cleanInstallGuideSteps,
          guideVideos: cleanGuideVideos,
          linkedSoftwareIds: cleanLinkedIds,
          licenseGroupId: cleanLicenseGroupId,
          ...pricingFields,
          downloadsCount: 0,
          status: 'active',
          featured: Boolean(softwareForm.featured),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // Auto-sync bidirectional links, shared license group & optional pricing/plans to selected versions
      if (softwareForm.syncLinksTwoWay || softwareForm.syncPricingAcrossLinked) {
        const allGroupMembers = [docId, ...cleanLinkedIds];
        for (const targetId of cleanLinkedIds) {
          const targetItem = softwareList.find((s) => s.id === targetId);
          if (!targetItem) continue;

          const patch: Record<string, unknown> = {
            updatedAt: serverTimestamp(),
          };

          if (softwareForm.syncLinksTwoWay) {
            const nextTargetLinks = Array.from(
              new Set([
                ...(targetItem.linkedSoftwareIds || []).filter((lid) => lid !== editingId),
                ...allGroupMembers,
              ])
            )
              .filter((lid) => lid !== targetId)
              .slice(0, 10);
            patch.linkedSoftwareIds = nextTargetLinks;
            if (cleanLicenseGroupId) {
              patch.licenseGroupId = cleanLicenseGroupId;
            }
          }

          if (softwareForm.syncPricingAcrossLinked) {
            Object.assign(patch, pricingFields);
          }

          await updateDoc(doc(db, 'software', targetId), patch).catch(() => {});
        }
      }

      if (softwareForm.syncLinksTwoWay) {

        // Remove stale back-links from software that were explicitly unchecked
        const removedIds = previousLinkedIds.filter((pid) => !cleanLinkedIds.includes(pid));
        for (const removedId of removedIds) {
          const targetItem = softwareList.find((s) => s.id === removedId);
          if (!targetItem) continue;
          const filtered = (targetItem.linkedSoftwareIds || []).filter(
            (lid) => lid !== docId && lid !== editingId
          );
          await updateDoc(doc(db, 'software', removedId), {
            linkedSoftwareIds: filtered,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      }
      // Remove any replaced or discarded GitHub Release files no longer referenced anywhere
      const finalKeptSet = new Set(
        [
          softwareForm.downloadUrl.trim(),
          softwareForm.thumbnailUrl.trim(),
          ...softwareForm.screenshots.map((s) => s.trim()),
          ...cleanInstallGuideSteps.map((st) =>
            st.mediaType === 'image' ? (st.imageUrl || '').trim() : ''
          ),
        ].filter(Boolean)
      );
      const referencedElsewhere = getReferencedGitHubUrls(
        editingId ? [editingId, cleanSlug] : [cleanSlug],
        false
      );
      const orphanedUrls = [
        ...originalSoftwareAssetsRef.current,
        ...sessionSoftwareUploadsRef.current,
      ].filter((url) => {
        const trimmed = url.trim();
        return trimmed && !finalKeptSet.has(trimmed) && !referencedElsewhere.has(trimmed);
      });
      if (orphanedUrls.length > 0 && isOwner) {
        void deleteGitHubAssets(orphanedUrls);
      }

      const savedSnapshot = {
        name: softwareForm.name.trim(),
        slug: cleanSlug,
        tagline: softwareForm.tagline.trim(),
        description: softwareForm.description.trim(),
        category: softwareForm.category,
        platform: softwareForm.platform,
        fileType: softwareForm.fileType,
        version: softwareForm.version.trim(),
        fileSize: softwareForm.fileSize.trim(),
        downloadUrl: softwareForm.downloadUrl.trim(),
        thumbnailUrl: softwareForm.thumbnailUrl.trim(),
        screenshots: softwareForm.screenshots,
        installGuide: legacyInstallGuide,
        installGuideSteps: cleanInstallGuideSteps,
        guideVideos: cleanGuideVideos,
        linkedSoftwareIds: cleanLinkedIds,
        licenseGroupId: cleanLicenseGroupId,
        ...pricingFields,
        featured: Boolean(softwareForm.featured),
      };
      const prevSw = editingId ? softwareList.find((s) => s.id === editingId) : undefined;
      void logModeratorAction({
        action: editingId ? 'software_update' : 'software_create',
        targetType: 'software',
        targetId: cleanSlug,
        targetLabel: softwareForm.name.trim() || cleanSlug,
        before: prevSw,
        after: savedSnapshot,
      });

      void invalidateServerLicenseCache(undefined, true);
      sessionSoftwareUploadsRef.current = [];
      originalSoftwareAssetsRef.current = [];
      setShowSoftwareModal(false);
    } catch (err) {
      const fbCode =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const rawMsg = err instanceof Error ? err.message : String(err);
      const existingDoc = editingId ? softwareList.find((s) => s.id === editingId) : undefined;
      const allowedSoftwareKeys = new Set([
        'id',
        'name',
        'slug',
        'tagline',
        'description',
        'category',
        'platform',
        'fileType',
        'version',
        'fileSize',
        'downloadUrl',
        'thumbnailUrl',
        'screenshots',
        'installGuide',
        'installGuideSteps',
        'guideVideos',
        'linkedSoftwareIds',
        'licenseGroupId',
        'price',
        'pricingMode',
        'currency',
        'plans',
        'generateLicenseKey',
        'gracePeriodHours',
        'maxDevices',
        'maxTransfersPerMonth',
        'downloadsCount',
        'status',
        'featured',
        'createdAt',
        'updatedAt',
      ]);
      const extraKeys = existingDoc
        ? Object.keys(existingDoc).filter((k) => !allowedSoftwareKeys.has(k))
        : [];
      const extraHint =
        extraKeys.length > 0 ? ` Extra field(s) in existing doc: ${extraKeys.join(', ')}.` : '';
      const rulesHint =
        fbCode === 'permission-denied'
          ? ` Firestore rejected software/${docId} [permission-denied] (isValidSoftware rule check or published Rules mismatch).${extraHint}`
          : '';
      console.error('Failed to save software:', {
        path: `software/${docId}`,
        code: fbCode,
        error: rawMsg,
        extraKeys,
        installGuideStepsCount: cleanInstallGuideSteps.length,
        plansCount: pricingFields.plans.length,
        guideVideosCount: cleanGuideVideos.length,
      });
      setUploadError(
        `Could not save changes${fbCode ? ` (${fbCode})` : ''}: ${rawMsg}${rulesHint}`
      );
    } finally {
      setSavingSoftware(false);
    }
  };

  const toggleArchiveSoftware = async (item: SoftwareItem) => {
    const nextStatus = item.status === 'active' ? 'archived' : 'active';
    try {
      await updateDoc(doc(db, 'software', item.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      void logModeratorAction({
        action: nextStatus === 'archived' ? 'software_archive' : 'software_restore',
        targetType: 'software',
        targetId: item.id,
        targetLabel: item.name,
        before: { status: item.status },
        after: { status: nextStatus },
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `software/${item.id}`);
    }
  };

  const handleDeleteSoftware = async (item: SoftwareItem) => {
    try {
      const referencedElsewhere = getReferencedGitHubUrls([item.id], false);
      const candidateUrls = [
        item.downloadUrl,
        item.thumbnailUrl || '',
        ...(item.screenshots || []),
        ...(item.installGuideSteps || []).map((st) =>
          st?.mediaType === 'image' ? st.imageUrl || '' : ''
        ),
      ]
        .map((u) => u.trim())
        .filter((u) => u && !referencedElsewhere.has(u));

      await deleteGitHubAssets(candidateUrls);
      await deleteDoc(doc(db, 'software', item.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `software/${item.id}`);
    }
  };

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = couponForm.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (cleanCode.length < 2) return;
    setSavingCoupon(true);
    try {
      const couponPayload = {
        code: cleanCode,
        discountType: couponForm.discountType,
        discountValue: Number(couponForm.discountValue),
        scope: couponForm.scope,
        targetSoftwareIds: couponForm.scope === 'specific' ? couponForm.targetSoftwareIds : [],
        expiryDate: couponForm.expiryDate,
        usageLimit: Number(couponForm.usageLimit) || 100,
        usedCount: 0,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const existingCoupon = coupons.find((c) => c.id === cleanCode);
      await setDoc(doc(db, 'coupons', cleanCode), couponPayload);
      void logModeratorAction({
        action: existingCoupon ? 'coupon_update' : 'coupon_create',
        targetType: 'coupon',
        targetId: cleanCode,
        targetLabel: cleanCode,
        before: existingCoupon,
        after: {
          code: cleanCode,
          discountType: couponPayload.discountType,
          discountValue: couponPayload.discountValue,
          scope: couponPayload.scope,
          targetSoftwareIds: couponPayload.targetSoftwareIds,
          expiryDate: couponPayload.expiryDate,
          usageLimit: couponPayload.usageLimit,
          active: true,
        },
      });
      setCouponForm(EMPTY_COUPON_FORM);
      setShowCouponModal(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `coupons/${cleanCode}`);
    } finally {
      setSavingCoupon(false);
    }
  };

  const toggleCouponActive = async (c: CouponCode) => {
    try {
      await updateDoc(doc(db, 'coupons', c.id), {
        active: !c.active,
        updatedAt: serverTimestamp(),
      });
      void logModeratorAction({
        action: c.active ? 'coupon_disable' : 'coupon_enable',
        targetType: 'coupon',
        targetId: c.id,
        targetLabel: c.code,
        before: { active: c.active },
        after: { active: !c.active },
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `coupons/${c.id}`);
    }
  };

  const handleDeleteCoupon = async (id: string) => {
    if (!isOwner) return;
    try {
      await deleteDoc(doc(db, 'coupons', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `coupons/${id}`);
    }
  };

  const handleHeroBannerUpload = async (file: File) => {
    setHeroBannerError(null);
    setHeroBannerSuccess(false);
    setHeroBannerUploading(true);
    setHeroBannerUploadProgress(0);
    try {
      const optimized = await optimizeImageToWebP(file, { maxDimension: 1920, quality: 0.84 });
      const url = await uploadToGitHubReleases(optimized, setHeroBannerUploadProgress);
      sessionHeroUploadsRef.current.push(url);
      setHeroBannerUrl(url);
    } catch (err) {
      setHeroBannerError(err instanceof Error ? err.message : 'Hero banner upload failed');
    } finally {
      setHeroBannerUploading(false);
      setHeroBannerUploadProgress(null);
    }
  };

  const handleSaveHeroBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    setHeroBannerSaving(true);
    setHeroBannerError(null);
    setHeroBannerSuccess(false);
    const finalBannerUrl = heroBannerUrl.trim();
    try {
      await setDoc(
        doc(db, 'settings', 'hero'),
        {
          heroImageUrl: finalBannerUrl,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      const referencedInSoftware = getReferencedGitHubUrls([], true);
      const orphanedBannerUrls = [
        savedHeroBannerRef.current,
        ...sessionHeroUploadsRef.current,
      ]
        .map((u) => u.trim())
        .filter((u) => u && u !== finalBannerUrl && !referencedInSoftware.has(u));
      if (orphanedBannerUrls.length > 0) {
        void deleteGitHubAssets(orphanedBannerUrls);
      }
      savedHeroBannerRef.current = finalBannerUrl;
      sessionHeroUploadsRef.current = [];

      setHeroBannerSuccess(true);
      setTimeout(() => setHeroBannerSuccess(false), 4000);
    } catch (err) {
      setHeroBannerError(err instanceof Error ? err.message : 'Failed to save hero banner');
      handleFirestoreError(err, OperationType.WRITE, 'settings/hero');
    } finally {
      setHeroBannerSaving(false);
    }
  };

  const handleResetHeroBanner = async () => {
    setHeroBannerSaving(true);
    setHeroBannerError(null);
    setHeroBannerSuccess(false);
    try {
      await setDoc(
        doc(db, 'settings', 'hero'),
        {
          heroImageUrl: '',
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      const referencedInSoftware = getReferencedGitHubUrls([], true);
      const orphanedBannerUrls = [
        savedHeroBannerRef.current,
        ...sessionHeroUploadsRef.current,
      ]
        .map((u) => u.trim())
        .filter((u) => u && !referencedInSoftware.has(u));
      if (orphanedBannerUrls.length > 0) {
        void deleteGitHubAssets(orphanedBannerUrls);
      }
      savedHeroBannerRef.current = '';
      sessionHeroUploadsRef.current = [];
      setHeroBannerUrl('');
      setHeroBannerSuccess(true);
      setTimeout(() => setHeroBannerSuccess(false), 4000);
    } catch (err) {
      setHeroBannerError(err instanceof Error ? err.message : 'Failed to reset hero banner');
      handleFirestoreError(err, OperationType.WRITE, 'settings/hero');
    } finally {
      setHeroBannerSaving(false);
    }
  };

  const handleSaveContactSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactSaving(true);
    setContactError(null);
    setContactSuccess(false);
    try {
      await setDoc(
        doc(db, 'settings', 'contact'),
        {
          contactEmail: contactEmail.trim(),
          facebookUrl: facebookUrl.trim(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setContactSuccess(true);
      setTimeout(() => setContactSuccess(false), 4000);
    } catch (err) {
      setContactError(err instanceof Error ? err.message : 'Failed to save contact settings');
      handleFirestoreError(err, OperationType.WRITE, 'settings/contact');
    } finally {
      setContactSaving(false);
    }
  };

  const handleSavePaymentSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaymentSaving(true);
    setPaymentSuccess(false);
    try {
      await setDoc(
        doc(db, 'settings', 'payment'),
        {
          bkashNumber: bkashNumber.trim(),
          nagadNumber: nagadNumber.trim(),
          bkashEnabled: Boolean(bkashEnabled),
          nagadEnabled: Boolean(nagadEnabled),
          paymentNote: paymentNote.trim(),
          defaultGraceHours: Math.max(0, Math.min(168, Number(defaultGraceHours) || 0)),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setPaymentSuccess(true);
      setTimeout(() => setPaymentSuccess(false), 4000);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/payment');
    } finally {
      setPaymentSaving(false);
    }
  };

  const handleUpdateOrderStatus = async (order: PaymentOrder, nextStatus: LicenseStatus) => {
    try {
      const batch = writeBatch(db);
      const isRenewalOrder = order.orderType === 'renewal';

      if (isRenewalOrder && nextStatus === 'verified' && !order.renewalApplied && order.licenseKey) {
        const licRef = doc(db, 'licenses', order.licenseKey);
        const licSnap = await getDoc(licRef);
        if (!licSnap.exists()) {
          throw new Error('Target license key not found for this renewal order.');
        }
        const licData = licSnap.data() as LicenseRecord;
        const nowMs = Date.now();
        const previousExpiresAtMs = Number(licData.expiresAtMs || 0);
        const durationDays =
          typeof order.durationDays === 'number' && order.durationDays >= 0
            ? Math.floor(order.durationDays)
            : 365;
        const nextExpiresAtMs =
          durationDays === 0
            ? 0
            : Math.floor(
                (previousExpiresAtMs > nowMs ? previousExpiresAtMs : nowMs) +
                  durationDays * 86400 * 1000
              );

        batch.update(doc(db, 'orders', order.orderId), {
          status: 'verified',
          renewalApplied: true,
          previousExpiresAtMs,
          expiresAtMs: nextExpiresAtMs,
          updatedAt: serverTimestamp(),
        });
        const licenseUpdate: Record<string, unknown> = {
          status: 'verified',
          expiresAtMs: nextExpiresAtMs,
          durationDays,
          updatedAt: serverTimestamp(),
        };
        if (order.planId) licenseUpdate.planId = order.planId;
        if (order.planName) licenseUpdate.planName = order.planName;
        batch.update(licRef, licenseUpdate);
        await batch.commit();
        void invalidateServerLicenseCache(order.licenseKey);
        void logModeratorAction({
          action: 'renewal_verified',
          targetType: 'order',
          targetId: order.orderId,
          targetLabel: `${order.softwareName} (${order.licenseKey})`,
          before: { status: order.status, expiresAtMs: previousExpiresAtMs, renewalApplied: false },
          after: { status: 'verified', expiresAtMs: nextExpiresAtMs, renewalApplied: true },
        });
        return;
      }

      batch.update(doc(db, 'orders', order.orderId), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      // For unapplied renewal orders, do not overwrite/lock the user's existing active license.
      if (order.licenseKey && !isRenewalOrder) {
        batch.update(doc(db, 'licenses', order.licenseKey), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      if (order.licenseKey && !isRenewalOrder) {
        void invalidateServerLicenseCache(order.licenseKey);
      }
      void logModeratorAction({
        action: `order_${nextStatus}`,
        targetType: 'order',
        targetId: order.orderId,
        targetLabel: `${order.softwareName} (${order.licenseKey || order.trxId})`,
        before: { status: order.status, licenseKey: order.licenseKey || '' },
        after: { status: nextStatus, licenseKey: order.licenseKey || '' },
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.orderId}`);
    }
  };

  const handleDeleteOrderAndLicense = async (order: PaymentOrder) => {
    setDeletingOrder(true);
    try {
      await deleteDoc(doc(db, 'orders', order.orderId));
      // Never delete the original active license when deleting a renewal order record.
      if (order.licenseKey && order.orderType !== 'renewal') {
        await deleteDoc(doc(db, 'licenses', order.licenseKey));
        void invalidateServerLicenseCache(order.licenseKey);
      }
      setPendingDeleteOrder(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `orders/${order.orderId}`);
    } finally {
      setDeletingOrder(false);
    }
  };

  const copyLicenseToken = (text: string, tokenKey: string) => {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopiedKeyId(tokenKey);
        setTimeout(() => setCopiedKeyId((prev) => (prev === tokenKey ? null : prev)), 1800);
      })
      .catch(() => {});
  };

  const showLicenseBanner = (type: 'success' | 'error', message: string) => {
    setLicenseFeedback({ type, message });
    setTimeout(() => setLicenseFeedback(null), 3500);
  };

  const getEffectiveTransferStats = (lic: LicenseRecord) => {
    const sw = softwareList.find((s) => s.id === lic.softwareId);
    const maxTransfers =
      typeof lic.maxTransfersPerMonth === 'number'
        ? lic.maxTransfersPerMonth
        : typeof sw?.maxTransfersPerMonth === 'number'
        ? sw.maxTransfersPerMonth
        : 3;
    const thirtyDaysMs = 30 * 86400000;
    const windowStart = Number(lic.transferWindowStartMs || 0);
    const used =
      windowStart > 0 && Date.now() - windowStart < thirtyDaysMs
        ? Math.max(0, Number(lic.transferCount || 0))
        : 0;
    return { maxTransfers, used };
  };

  const handleResetLicenseDevices = async (lic: LicenseRecord) => {
    const docId = lic.id || lic.licenseKey;
    setLicenseActionBusyId(docId);
    try {
      await updateDoc(doc(db, 'licenses', docId), {
        boundDevices: [],
        transferCount: 0,
        transferWindowStartMs: Date.now(),
        updatedAt: serverTimestamp(),
      });
      void invalidateServerLicenseCache(lic.licenseKey);
      void logModeratorAction({
        action: 'license_reset_devices',
        targetType: 'license',
        targetId: docId,
        targetLabel: lic.licenseKey,
        before: {
          boundDevices: lic.boundDevices || [],
          transferCount: lic.transferCount || 0,
          transferWindowStartMs: lic.transferWindowStartMs || 0,
        },
        after: { boundDevices: [], transferCount: 0 },
      });
      showLicenseBanner('success', `Devices & monthly transfer counter reset for ${lic.licenseKey}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `licenses/${docId}`);
    } finally {
      setLicenseActionBusyId(null);
    }
  };

  const handleExtendLicenseDays = async (lic: LicenseRecord, days: number) => {
    const docId = lic.id || lic.licenseKey;
    setLicenseActionBusyId(docId);
    try {
      const baseMs = Math.max(Date.now(), Number(lic.expiresAtMs || 0));
      const nextExpiresAtMs = days === 0 ? 0 : Math.floor(baseMs + days * 86400000);
      const batch = writeBatch(db);
      batch.update(doc(db, 'licenses', docId), {
        expiresAtMs: nextExpiresAtMs,
        updatedAt: serverTimestamp(),
      });
      if (lic.orderId && orders.some((o) => o.orderId === lic.orderId)) {
        batch.update(doc(db, 'orders', lic.orderId), {
          expiresAtMs: nextExpiresAtMs,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      void invalidateServerLicenseCache(lic.licenseKey);
      void logModeratorAction({
        action: days === 0 ? 'license_lifetime' : `license_extend_${days}d`,
        targetType: 'license',
        targetId: docId,
        targetLabel: lic.licenseKey,
        before: { expiresAtMs: Number(lic.expiresAtMs || 0), orderId: lic.orderId || '' },
        after: { expiresAtMs: nextExpiresAtMs, orderId: lic.orderId || '' },
      });
      showLicenseBanner(
        'success',
        days === 0
          ? `${lic.licenseKey} upgraded to Lifetime`
          : `${lic.licenseKey} extended by +${days} days`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `licenses/${docId}`);
    } finally {
      setLicenseActionBusyId(null);
    }
  };

  const handleToggleLicenseStatus = async (lic: LicenseRecord, nextStatus: LicenseStatus) => {
    const docId = lic.id || lic.licenseKey;
    setLicenseActionBusyId(docId);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'licenses', docId), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      if (lic.orderId && orders.some((o) => o.orderId === lic.orderId)) {
        batch.update(doc(db, 'orders', lic.orderId), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      void invalidateServerLicenseCache(lic.licenseKey);
      void logModeratorAction({
        action: `license_${nextStatus}`,
        targetType: 'license',
        targetId: docId,
        targetLabel: lic.licenseKey,
        before: { status: lic.status, orderId: lic.orderId || '' },
        after: { status: nextStatus, orderId: lic.orderId || '' },
      });
      showLicenseBanner('success', `${lic.licenseKey} marked as ${nextStatus}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `licenses/${docId}`);
    } finally {
      setLicenseActionBusyId(null);
    }
  };

  const openEditLicenseModal = (lic: LicenseRecord) => {
    const { maxTransfers } = getEffectiveTransferStats(lic);
    const hasExpiry = Number(lic.expiresAtMs || 0) > 0;
    const expiryDate = hasExpiry
      ? new Date(Number(lic.expiresAtMs)).toISOString().slice(0, 10)
      : new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    setEditingLicense(lic);
    setLicenseEditForm({
      status: lic.status,
      isLifetime: !hasExpiry,
      expiryDate,
      maxDevices: Math.max(1, Math.min(50, Math.floor(Number(lic.maxDevices || 1)))),
      maxTransfersPerMonth: Math.max(0, Math.min(100, Math.floor(maxTransfers))),
    });
  };

  const handleSaveLicenseEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLicense) return;
    const docId = editingLicense.id || editingLicense.licenseKey;
    setSavingLicenseEdit(true);
    try {
      const parsedDateMs = licenseEditForm.isLifetime
        ? 0
        : new Date(`${licenseEditForm.expiryDate}T23:59:59`).getTime();
      const nextExpiresAtMs =
        !licenseEditForm.isLifetime && Number.isFinite(parsedDateMs) && parsedDateMs > 0
          ? Math.floor(parsedDateMs)
          : 0;
      const nextMaxDevices = Math.max(
        1,
        Math.min(50, Math.floor(Number(licenseEditForm.maxDevices) || 1))
      );
      const nextMaxTransfers = Math.max(
        0,
        Math.min(100, Math.floor(Number(licenseEditForm.maxTransfersPerMonth) || 0))
      );

      const batch = writeBatch(db);
      batch.update(doc(db, 'licenses', docId), {
        status: licenseEditForm.status,
        expiresAtMs: nextExpiresAtMs,
        maxDevices: nextMaxDevices,
        maxTransfersPerMonth: nextMaxTransfers,
        updatedAt: serverTimestamp(),
      });
      if (editingLicense.orderId && orders.some((o) => o.orderId === editingLicense.orderId)) {
        batch.update(doc(db, 'orders', editingLicense.orderId), {
          status: licenseEditForm.status,
          expiresAtMs: nextExpiresAtMs,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      void invalidateServerLicenseCache(editingLicense.licenseKey);
      void logModeratorAction({
        action: 'license_edit',
        targetType: 'license',
        targetId: docId,
        targetLabel: editingLicense.licenseKey,
        before: {
          status: editingLicense.status,
          expiresAtMs: Number(editingLicense.expiresAtMs || 0),
          maxDevices: Number(editingLicense.maxDevices || 1),
          maxTransfersPerMonth: getEffectiveTransferStats(editingLicense).maxTransfers,
          orderId: editingLicense.orderId || '',
        },
        after: {
          status: licenseEditForm.status,
          expiresAtMs: nextExpiresAtMs,
          maxDevices: nextMaxDevices,
          maxTransfersPerMonth: nextMaxTransfers,
          orderId: editingLicense.orderId || '',
        },
      });
      showLicenseBanner('success', `Updated license ${editingLicense.licenseKey}`);
      setEditingLicense(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `licenses/${docId}`);
    } finally {
      setSavingLicenseEdit(false);
    }
  };

  // Owner-Only Moderator Management Handlers
  const showModBanner = (type: 'success' | 'error', message: string) => {
    setModFeedback({ type, message });
    setTimeout(() => setModFeedback(null), 4000);
  };

  const handleCreateModerator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isOwner) return;
    setModSubmitting(true);
    setModFeedback(null);
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/admin/moderators', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          displayName: modForm.displayName.trim(),
          email: modForm.email.trim().toLowerCase(),
          password: modForm.password,
        }),
      });
      const data = (await resp.json()) as { error?: string; email?: string };
      if (!resp.ok) {
        showModBanner('error', data.error || 'Failed to add moderator.');
        return;
      }
      setModForm({ displayName: '', email: '', password: '' });
      showModBanner(
        'success',
        `Moderator ${data.email} added! They must sign in using Email & Password (Google login is blocked).`
      );
    } catch {
      showModBanner('error', 'Network error creating moderator account.');
    } finally {
      setModSubmitting(false);
    }
  };

  const handleToggleModeratorActive = async (mod: ModeratorRecord) => {
    if (!user || !isOwner) return;
    setBusyModUid(mod.uid);
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch(`/api/admin/moderators/${encodeURIComponent(mod.uid)}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ active: !mod.active }),
      });
      const data = (await resp.json()) as { error?: string };
      if (!resp.ok) {
        showModBanner('error', data.error || 'Failed to update moderator status.');
        return;
      }
      showModBanner(
        'success',
        !mod.active ? `${mod.email} re-enabled.` : `${mod.email} disabled immediately.`
      );
    } catch {
      showModBanner('error', 'Network error updating moderator.');
    } finally {
      setBusyModUid(null);
    }
  };

  const handleResetModeratorPassword = async (mod: ModeratorRecord) => {
    if (!user || !isOwner || resetPwValue.length < 6) {
      showModBanner('error', 'Password must be at least 6 characters.');
      return;
    }
    setBusyModUid(mod.uid);
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch(`/api/admin/moderators/${encodeURIComponent(mod.uid)}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ password: resetPwValue }),
      });
      const data = (await resp.json()) as { error?: string };
      if (!resp.ok) {
        showModBanner('error', data.error || 'Failed to reset password.');
        return;
      }
      setResetPwUid(null);
      setResetPwValue('');
      showModBanner('success', `Password updated for ${mod.email}.`);
    } catch {
      showModBanner('error', 'Network error resetting password.');
    } finally {
      setBusyModUid(null);
    }
  };

  const handleRemoveModerator = async (mod: ModeratorRecord) => {
    if (!user || !isOwner) return;
    setBusyModUid(mod.uid);
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch(`/api/admin/moderators/${encodeURIComponent(mod.uid)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const data = (await resp.json()) as { error?: string };
      if (!resp.ok) {
        showModBanner('error', data.error || 'Failed to remove moderator.');
        return;
      }
      showModBanner('success', `Moderator ${mod.email} removed permanently.`);
    } catch {
      showModBanner('error', 'Network error removing moderator.');
    } finally {
      setBusyModUid(null);
    }
  };

  // Owner-Only Audit Log Review & 1-Click Restore Handlers
  const handleMarkLogReviewed = async (log: AuditLogEntry) => {
    if (!isOwner || !user) return;
    setBusyLogId(log.id);
    try {
      await updateDoc(doc(db, 'auditLogs', log.id), {
        reviewed: true,
        reviewedBy: (user.email || '').toLowerCase(),
        reviewedAtMs: Date.now(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `auditLogs/${log.id}`);
    } finally {
      setBusyLogId(null);
    }
  };

  const handleDeleteAuditLog = async (log: AuditLogEntry) => {
    if (!isOwner) return;
    setBusyLogId(log.id);
    try {
      await deleteDoc(doc(db, 'auditLogs', log.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `auditLogs/${log.id}`);
    } finally {
      setBusyLogId(null);
    }
  };

  const handleRestoreAuditLog = async (log: AuditLogEntry) => {
    if (!isOwner || !user) return;
    setBusyLogId(log.id);
    try {
      const beforeObj = log.beforeJson
        ? (JSON.parse(log.beforeJson) as Record<string, unknown>)
        : null;

      if (log.targetType === 'software') {
        if (!beforeObj) {
          // Was a newly created software item — confirm removal
          await deleteDoc(doc(db, 'software', log.targetId));
          showModBanner('success', `Reverted creation: deleted software "${log.targetLabel}".`);
        } else {
          await updateDoc(doc(db, 'software', log.targetId), {
            ...beforeObj,
            updatedAt: serverTimestamp(),
          });
          showModBanner('success', `Restored previous version of "${log.targetLabel}".`);
        }
        void invalidateServerLicenseCache(undefined, true);
      } else if (log.targetType === 'coupon') {
        if (!beforeObj) {
          await deleteDoc(doc(db, 'coupons', log.targetId));
          showModBanner('success', `Reverted creation: deleted coupon "${log.targetLabel}".`);
        } else {
          await updateDoc(doc(db, 'coupons', log.targetId), {
            ...beforeObj,
            updatedAt: serverTimestamp(),
          });
          showModBanner('success', `Restored previous state of coupon "${log.targetLabel}".`);
        }
      } else if (log.targetType === 'order' && beforeObj) {
        const batch = writeBatch(db);
        const orderPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
        if (typeof beforeObj.status === 'string') orderPatch.status = beforeObj.status;
        batch.update(doc(db, 'orders', log.targetId), orderPatch);
        if (typeof beforeObj.licenseKey === 'string' && beforeObj.licenseKey) {
          batch.update(doc(db, 'licenses', beforeObj.licenseKey), {
            ...orderPatch,
          });
          void invalidateServerLicenseCache(beforeObj.licenseKey);
        }
        await batch.commit();
        showModBanner('success', `Restored order "${log.targetLabel}".`);
      } else if (log.targetType === 'license' && beforeObj) {
        const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
        if (typeof beforeObj.status === 'string') patch.status = beforeObj.status;
        if (typeof beforeObj.expiresAtMs === 'number') patch.expiresAtMs = beforeObj.expiresAtMs;
        if (typeof beforeObj.maxDevices === 'number') patch.maxDevices = beforeObj.maxDevices;
        if (typeof beforeObj.maxTransfersPerMonth === 'number') {
          patch.maxTransfersPerMonth = beforeObj.maxTransfersPerMonth;
        }
        if (Array.isArray(beforeObj.boundDevices)) patch.boundDevices = beforeObj.boundDevices;
        if (typeof beforeObj.transferCount === 'number') patch.transferCount = beforeObj.transferCount;
        if (typeof beforeObj.transferWindowStartMs === 'number') {
          patch.transferWindowStartMs = beforeObj.transferWindowStartMs;
        }
        const batch = writeBatch(db);
        batch.update(doc(db, 'licenses', log.targetId), patch);
        if (
          typeof beforeObj.orderId === 'string' &&
          beforeObj.orderId &&
          orders.some((o) => o.orderId === beforeObj.orderId)
        ) {
          const ordPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
          if (typeof beforeObj.status === 'string') ordPatch.status = beforeObj.status;
          if (typeof beforeObj.expiresAtMs === 'number') ordPatch.expiresAtMs = beforeObj.expiresAtMs;
          batch.update(doc(db, 'orders', beforeObj.orderId), ordPatch);
        }
        await batch.commit();
        void invalidateServerLicenseCache(log.targetId);
        showModBanner('success', `Restored license "${log.targetLabel}".`);
      } else if (log.targetType === 'review' && beforeObj) {
        const idToken = await user.getIdToken();
        const restoreRes = await fetch('/api/admin/reviews/restore', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${idToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ review: beforeObj }),
        });
        if (!restoreRes.ok) {
          const errJson = (await restoreRes.json().catch(() => ({}))) as { message?: string };
          throw new Error(errJson.message || 'Could not restore review.');
        }
        showModBanner('success', `Restored review "${log.targetLabel}".`);
      }

      await updateDoc(doc(db, 'auditLogs', log.id), {
        reviewed: true,
        reviewedBy: (user.email || '').toLowerCase(),
        reviewedAtMs: Date.now(),
        restoredAtMs: Date.now(),
      });
    } catch (err) {
      showModBanner(
        'error',
        err instanceof Error ? err.message : 'Could not restore this change.'
      );
    } finally {
      setBusyLogId(null);
    }
  };

  const handleManualClearLicenseCache = async () => {
    setClearingLicenseCache(true);
    try {
      await invalidateServerLicenseCache(undefined, true);
      showLicenseBanner('success', 'Server 24h license cache cleared.');
    } finally {
      setClearingLicenseCache(false);
    }
  };

  const licenseSummaryStats = useMemo(() => {
    const now = Date.now();
    let verified = 0;
    let provisional = 0;
    let expiredOrRevoked = 0;
    for (const lic of licenses) {
      const isExpired = Number(lic.expiresAtMs || 0) > 0 && Number(lic.expiresAtMs) <= now;
      if (lic.status === 'revoked' || isExpired) expiredOrRevoked += 1;
      else if (lic.status === 'verified') verified += 1;
      else if (lic.status === 'provisional') provisional += 1;
    }
    return { total: licenses.length, verified, provisional, expiredOrRevoked };
  }, [licenses]);

  const filteredLicenses = useMemo(() => {
    const now = Date.now();
    const q = licenseSearch.trim().toLowerCase();
    return licenses.filter((lic) => {
      const isExpired = Number(lic.expiresAtMs || 0) > 0 && Number(lic.expiresAtMs) <= now;
      if (licenseStatusFilter === 'expired') {
        if (!isExpired) return false;
      } else if (licenseStatusFilter !== 'all') {
        if (lic.status !== licenseStatusFilter) return false;
      }
      if (!q) return true;
      return (
        lic.licenseKey.toLowerCase().includes(q) ||
        (lic.softwareName || '').toLowerCase().includes(q) ||
        (lic.softwareId || '').toLowerCase().includes(q) ||
        (lic.orderId || '').toLowerCase().includes(q) ||
        (lic.trxId || '').toLowerCase().includes(q) ||
        (lic.senderPhone || '').toLowerCase().includes(q)
      );
    });
  }, [licenses, licenseSearch, licenseStatusFilter]);

  const getValidityMeta = (ord: PaymentOrder, lic?: LicenseRecord) => {
    const expiresAtMs = lic?.expiresAtMs ?? ord.expiresAtMs ?? 0;
    const durationDays = lic?.durationDays ?? ord.durationDays ?? 0;

    let totalLabel = 'Lifetime';
    if (expiresAtMs > 0 || durationDays > 0) {
      if (durationDays === 30) totalLabel = '1 Month (30d)';
      else if (durationDays === 60) totalLabel = '2 Months (60d)';
      else if (durationDays === 90) totalLabel = '3 Months (90d)';
      else if (durationDays === 180) totalLabel = '6 Months (180d)';
      else if (durationDays === 365) totalLabel = '1 Year (365d)';
      else if (durationDays === 730) totalLabel = '2 Years (730d)';
      else if (durationDays > 0) totalLabel = `${durationDays} Days`;
      else totalLabel = 'Timed';
    }

    if (expiresAtMs <= 0) {
      return {
        totalLabel: 'Lifetime',
        remainingLabel: 'No expiry',
        expiryDateStr: '—',
        tone: 'good' as const,
      };
    }

    const expiryDateStr = new Date(expiresAtMs).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
    const diffMs = expiresAtMs - Date.now();
    if (diffMs <= 0) {
      const daysAgo = Math.max(1, Math.floor(Math.abs(diffMs) / 86400000));
      return {
        totalLabel,
        remainingLabel: `Expired (${daysAgo}d ago)`,
        expiryDateStr,
        tone: 'expired' as const,
      };
    }
    if (diffMs < 86400000) {
      const hrs = Math.max(1, Math.ceil(diffMs / 3600000));
      return {
        totalLabel,
        remainingLabel: `${hrs}h left`,
        expiryDateStr,
        tone: 'warn' as const,
      };
    }
    const daysLeft = Math.ceil(diffMs / 86400000);
    return {
      totalLabel,
      remainingLabel: `${daysLeft} days left`,
      expiryDateStr,
      tone: daysLeft <= 7 ? ('warn' as const) : ('good' as const),
    };
  };

  const getOrderSmsDiagnostic = (
    ord: PaymentOrder,
    lic?: LicenseRecord
  ): { text: string; tone: 'error' | 'warn' | 'ready' } | null => {
    if (ord.status !== 'provisional' && ord.status !== 'payment_required') return null;

    const primaryTrx = (ord.trxId || '').toUpperCase().trim();
    const resubmittedTrx = (lic?.resubmittedTrxId || '').toUpperCase().trim();
    const targetTrx = resubmittedTrx || primaryTrx;
    if (!targetTrx) return null;

    const smsMatch = smsList.find((s) => s.trxId.toUpperCase().trim() === targetTrx);
    const verifiedElsewhere =
      orders.some(
        (o) =>
          o.orderId !== ord.orderId &&
          o.status === 'verified' &&
          o.trxId.toUpperCase().trim() === targetTrx
      ) ||
      licenses.some(
        (l) =>
          l.orderId !== ord.orderId &&
          l.status === 'verified' &&
          ((l.trxId || '').toUpperCase().trim() === targetTrx ||
            (l.resubmittedTrxId || '').toUpperCase().trim() === targetTrx)
      ) ||
      Boolean(
        smsMatch &&
          smsMatch.status === 'matched' &&
          smsMatch.matchedOrderId &&
          smsMatch.matchedOrderId !== ord.orderId
      );

    if (verifiedElsewhere) {
      return { text: 'TrxID already used on another order', tone: 'error' };
    }

    if (!smsMatch) return null;
    if (smsMatch.status === 'ignored') {
      return { text: 'SMS marked ignored', tone: 'warn' };
    }

    const isResubmitted = Boolean(resubmittedTrx && targetTrx === resubmittedTrx);
    const expectedProvider = isResubmitted
      ? lic?.resubmittedPaymentMethod || ord.paymentMethod
      : ord.paymentMethod;
    const expectedPhone = normalizeBdPhone(
      (isResubmitted ? lic?.resubmittedPhone || ord.senderPhone : ord.senderPhone) || ''
    );
    const smsPhone = normalizeBdPhone(smsMatch.senderPhone || '');

    if (expectedProvider && smsMatch.provider !== expectedProvider) {
      return {
        text: `Provider mismatch: SMS is ${smsMatch.provider.toUpperCase()}`,
        tone: 'error',
      };
    }

    if (expectedPhone && smsPhone && expectedPhone !== smsPhone) {
      return {
        text: `Phone mismatch: SMS ${smsMatch.senderPhone || 'unknown'}`,
        tone: 'error',
      };
    }

    if (Number(smsMatch.amount) + 0.0001 < Number(ord.amount)) {
      return {
        text: `Shortfall: Paid ৳${smsMatch.amount} / Need ৳${ord.amount}`,
        tone: 'error',
      };
    }

    return { text: 'Matching SMS ready — click Sync', tone: 'ready' };
  };

  if (authLoading) {
    return (
      <main className="max-w-md mx-auto px-4 py-24 text-center">
        <div className="h-8 w-8 mx-auto rounded-full border-2 border-teal-600 border-t-transparent animate-spin" />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="max-w-md mx-auto px-4 py-16">
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 space-y-6">
          <div className="space-y-2 text-center">
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-zinc-50">
              {t.admin.signInTitle}
            </h1>
            <p className="text-sm text-slate-500 dark:text-zinc-400">
              {t.admin.signInSubtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            className="w-full h-11 px-4 rounded-xl bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-sm font-semibold hover:bg-slate-800 dark:hover:bg-zinc-200 transition-colors cursor-pointer"
          >
            {t.admin.signInGoogle}
          </button>

          <div className="relative flex items-center justify-center">
            <span className="border-t border-slate-200 dark:border-zinc-800 w-full" />
            <span className="bg-white dark:bg-zinc-900 px-3 text-xs text-slate-400 whitespace-nowrap">
              {t.admin.orEmail}
            </span>
            <span className="border-t border-slate-200 dark:border-zinc-800 w-full" />
          </div>

          <form onSubmit={handleEmailSignIn} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                {t.admin.emailLabel}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm text-slate-900 dark:text-zinc-100"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                {t.admin.passwordLabel}
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm text-slate-900 dark:text-zinc-100"
              />
            </div>
            <button
              type="submit"
              className="w-full h-10 rounded-xl border border-slate-200 dark:border-zinc-700 text-sm font-semibold text-slate-900 dark:text-zinc-100 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              {t.admin.signInEmail}
            </button>
          </form>

          {authError && (
            <p className="text-xs text-red-600 dark:text-red-400 text-center">{authError}</p>
          )}
        </div>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="max-w-md mx-auto px-4 py-16">
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center space-y-4">
          <ShieldAlert className="w-10 h-10 mx-auto text-amber-600" />
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-zinc-50">
            {t.admin.unauthorizedTitle}
          </h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            {t.admin.unauthorizedSubtitle}
          </p>
          <p className="text-xs font-mono text-slate-400">{user.email}</p>
          <button
            type="button"
            onClick={logout}
            className="h-10 px-5 rounded-xl bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-sm font-semibold"
          >
            {t.admin.signOut}
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-zinc-800 pb-6">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-zinc-50">
              {t.admin.title}
            </h1>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                isOwner
                  ? 'bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                  : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
              }`}
            >
              {isOwner ? 'Owner' : 'Moderator'}
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">{t.admin.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {softwareList.length === 0 && (
            <button
              type="button"
              onClick={handleSeed}
              disabled={seeding}
              className="h-10 px-4 rounded-xl border border-teal-600/30 bg-teal-50 dark:bg-teal-950/30 text-teal-800 dark:text-teal-300 text-xs font-semibold inline-flex items-center gap-2 hover:bg-teal-100 dark:hover:bg-teal-950/50 transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              {t.admin.seedStarter}
            </button>
          )}
          <button
            type="button"
            onClick={logout}
            className="h-10 px-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-semibold text-slate-700 dark:text-zinc-300 inline-flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            {t.admin.signOut}
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-1">
          <p className="text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5" />
            {t.admin.stats.totalDownloads}
          </p>
          <p className="font-mono text-2xl font-bold text-slate-900 dark:text-zinc-50 tabular-nums">
            {stats.totalDownloads.toLocaleString()}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-1">
          <p className="text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
            <Package className="w-3.5 h-3.5" />
            {t.admin.stats.activePackages}
          </p>
          <p className="font-mono text-2xl font-bold text-slate-900 dark:text-zinc-50 tabular-nums">
            {stats.activePackages}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-1">
          <p className="text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
            <Tag className="w-3.5 h-3.5" />
            {t.admin.stats.activeCoupons}
          </p>
          <p className="font-mono text-2xl font-bold text-slate-900 dark:text-zinc-50 tabular-nums">
            {stats.activeCoupons}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-1">
          <p className="text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
            <BarChart3 className="w-3.5 h-3.5" />
            {t.admin.stats.recentEvents}
          </p>
          <p className="font-mono text-2xl font-bold text-slate-900 dark:text-zinc-50 tabular-nums">
            {stats.recentEvents}
          </p>
        </div>
      </div>

      {/* Workspace Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-zinc-900 rounded-xl border border-slate-200/70 dark:border-zinc-800 overflow-x-auto">
          {(
            (isOwner
              ? [
                  'software',
                  'payments',
                  'coupons',
                  'analytics',
                  'heroBanner',
                  'seoSettings',
                  'licenses',
                  'team',
                  'reviews',
                ]
              : ['software', 'payments', 'coupons', 'analytics', 'licenses', 'reviews']) as AdminTab[]
          ).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === tab
                  ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-50 shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
              }`}
            >
              {t.admin.tabs[tab]}
            </button>
          ))}
        </div>

        {activeTab === 'software' && (
          <button
            type="button"
            onClick={openAddSoftware}
            className="h-10 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {t.admin.addSoftware}
          </button>
        )}

        {activeTab === 'coupons' && (
          <button
            type="button"
            onClick={() => setShowCouponModal(true)}
            className="h-10 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {t.admin.addCoupon}
          </button>
        )}
      </div>

      {/* Tab 1: Software Management */}
      {activeTab === 'software' && (
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-zinc-800 text-xs font-medium text-slate-500 dark:text-zinc-400">
                <th className="py-3.5 px-5">Name</th>
                <th className="py-3.5 px-4">Platform</th>
                <th className="py-3.5 px-4">Version</th>
                <th className="py-3.5 px-4 text-right">Downloads</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80">
              {softwareList.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-zinc-800/40">
                  <td className="py-3.5 px-5">
                    <div className="font-semibold text-slate-900 dark:text-zinc-100">{item.name}</div>
                    <div className="text-xs text-slate-500 dark:text-zinc-400 font-mono">
                      {item.fileType} · {item.fileSize}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-slate-700 dark:text-zinc-300">{item.platform}</td>
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-700 dark:text-zinc-300">
                    {item.version}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-zinc-100">
                    {item.downloadsCount.toLocaleString()}
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`text-xs font-medium ${
                        item.status === 'active'
                          ? 'text-teal-700 dark:text-teal-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {item.status === 'active' ? t.admin.active : t.admin.archived}
                    </span>
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditSoftware(item)}
                        className="p-2 rounded-lg text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800"
                        title={t.admin.editSoftware}
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleArchiveSoftware(item)}
                        className="p-2 rounded-lg text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800"
                        title={item.status === 'active' ? t.admin.archive : t.admin.restore}
                      >
                        {item.status === 'active' ? (
                          <Archive className="w-4 h-4" />
                        ) : (
                          <RotateCcw className="w-4 h-4" />
                        )}
                      </button>
                      {isOwner && (
                        <button
                          type="button"
                          onClick={() => handleDeleteSoftware(item)}
                          className="p-2 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                          title={t.admin.delete}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab: Payments, Webhooks, Orders & Licenses */}
      {activeTab === 'payments' && (
        <div className="space-y-6">
          {/* Top Row: bKash/Nagad Settings + Android PaySync Webhook Status */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* bKash & Nagad Receiver Numbers Form (Owner Only) */}
            {isOwner && (
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-5">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-50 flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-teal-700 dark:text-teal-400" />
                  bKash &amp; Nagad Checkout Numbers
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                  Displayed to customers inside the checkout popup on paid &amp; freemium software pages.
                </p>
              </div>

              {paymentSuccess && (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 p-3 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                  <Check className="w-4 h-4" />
                  Payment numbers &amp; grace period settings saved!
                </div>
              )}

              <form onSubmit={handleSavePaymentSettings} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                        bKash Personal Number
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={bkashEnabled}
                          onChange={(e) => setBkashEnabled(e.target.checked)}
                        />
                        Enabled
                      </label>
                    </div>
                    <input
                      type="text"
                      value={bkashNumber}
                      onChange={(e) => setBkashNumber(e.target.value)}
                      placeholder="017XXXXXXXX"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 font-mono text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                        Nagad Personal Number
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={nagadEnabled}
                          onChange={(e) => setNagadEnabled(e.target.checked)}
                        />
                        Enabled
                      </label>
                    </div>
                    <input
                      type="text"
                      value={nagadNumber}
                      onChange={(e) => setNagadNumber(e.target.value)}
                      placeholder="018XXXXXXXX"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 font-mono text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                      Default Grace Period (Hours)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="168"
                      step="0.5"
                      value={defaultGraceHours}
                      onChange={(e) => setDefaultGraceHours(Number(e.target.value))}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 font-mono text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                      Checkout Instruction Note (Optional)
                    </label>
                    <input
                      type="text"
                      value={paymentNote}
                      onChange={(e) => setPaymentNote(e.target.value)}
                      placeholder="Send Money করে TrxID ও নাম্বার দিন — সাথে সাথেই লিংক পাবেন।"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={paymentSaving}
                  className="h-10 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {paymentSaving ? 'Saving...' : 'Save Payment Settings'}
                </button>
              </form>
            </div>
            )}

            {/* Android PaySync Webhook & Auto-Sync Card */}
            <div
              className={`${
                isOwner ? 'lg:col-span-5' : 'lg:col-span-12'
              } rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4`}
            >
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-50 flex items-center gap-2">
                  <Smartphone className="w-5 h-5 text-teal-700 dark:text-teal-400" />
                  Android PaySync Webhook
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                  Paste this URL into your Android SMS forwarder app with your <span className="font-mono">SMS_WEBHOOK_SECRET</span>.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 p-3 space-y-1.5">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 uppercase">
                  Webhook Endpoint URL
                </span>
                <div className="flex items-center justify-between gap-2">
                  <code className="text-xs font-mono text-slate-900 dark:text-teal-300 truncate">
                    {`${window.location.origin}/api/payments/sms-webhook`}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(
                        `${window.location.origin}/api/payments/sms-webhook`
                      );
                      setCopiedWebhook(true);
                      setTimeout(() => setCopiedWebhook(false), 2000);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-zinc-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    {copiedWebhook ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedWebhook ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-xl border border-slate-200 dark:border-zinc-800 p-3">
                  <span className="text-slate-500 dark:text-zinc-400 block text-[11px]">
                    SMS_WEBHOOK_SECRET
                  </span>
                  <span
                    className={`font-mono font-bold mt-0.5 inline-block ${
                      webhookStatus?.webhookSecretConfigured
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {webhookStatus === null
                      ? 'Checking...'
                      : webhookStatus.webhookSecretConfigured
                      ? 'Configured'
                      : 'Not Set'}
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-zinc-800 p-3">
                  <span className="text-slate-500 dark:text-zinc-400 block text-[11px]">
                    Direct Firebase Save
                  </span>
                  <span
                    className={`font-mono font-bold mt-0.5 inline-block ${
                      webhookStatus?.firebaseAdminConfigured
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {webhookStatus === null
                      ? 'Checking...'
                      : webhookStatus.firebaseAdminConfigured
                      ? 'Active (24/7)'
                      : 'Need SA Key (Buffered)'}
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-zinc-800 p-3">
                  <span className="text-slate-500 dark:text-zinc-400 block text-[11px]">
                    Buffered / Unsynced SMS
                  </span>
                  <span className="font-mono font-bold text-slate-900 dark:text-zinc-100 mt-0.5 inline-block">
                    {webhookStatus
                      ? `${webhookStatus.bufferedReceiptsCount} / ${webhookStatus.unsyncedCount}`
                      : '—'}
                  </span>
                </div>
              </div>

              {webhookStatus?.lastFirestoreSyncError && (
                <p className="text-xs font-mono text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-lg px-3 py-2">
                  Firebase Direct Save Error: {webhookStatus.lastFirestoreSyncError}
                </p>
              )}

              <button
                type="button"
                onClick={() => void syncSmsQueueAndMatch()}
                disabled={syncingSms}
                className="w-full h-10 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${syncingSms ? 'animate-spin' : ''}`} />
                <span>
                  {syncingSms ? 'Syncing & Matching...' : 'Sync Server SMS & Auto-Match Orders'}
                </span>
              </button>

              {syncSummary && (
                <p className="text-xs font-mono text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-900/50 rounded-lg px-3 py-2">
                  {syncSummary}
                </p>
              )}
            </div>
          </div>

          {/* Orders & License Management Table */}
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-zinc-50 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                Orders &amp; Generated Licenses ({orders.length})
              </h3>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {(['all', 'provisional', 'verified', 'payment_required', 'revoked'] as const).map(
                  (f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setOrderFilter(f)}
                      className={`px-2.5 py-1 rounded-lg font-medium capitalize cursor-pointer ${
                        orderFilter === f
                          ? 'bg-teal-700 text-white'
                          : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300'
                      }`}
                    >
                      {f.replace('_', ' ')}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-zinc-800 text-xs font-medium text-slate-500 dark:text-zinc-400">
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4">Software &amp; Plan</th>
                    <th className="py-3 px-4">Payment &amp; TrxID</th>
                    <th className="py-3 px-4">License Key</th>
                    <th className="py-3 px-4">Validity / Remaining</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80">
                  {(() => {
                    const filteredOrders = orders.filter(
                      (o) => orderFilter === 'all' || o.status === orderFilter
                    );
                    if (filteredOrders.length === 0) {
                      return (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-xs text-slate-400">
                            {orders.length === 0
                              ? 'No orders recorded yet.'
                              : `No orders with status "${orderFilter.replace('_', ' ')}".`}
                          </td>
                        </tr>
                      );
                    }
                    return filteredOrders.map((ord) => {
                      const lic =
                        licenses.find((l) => l.orderId === ord.orderId) ||
                        (ord.licenseKey
                          ? licenses.find((l) => l.licenseKey === ord.licenseKey)
                          : undefined);
                      const sym = ord.currency === 'BDT' ? '৳' : '$';
                      const validity = getValidityMeta(ord, lic);
                      const smsDiag = getOrderSmsDiagnostic(ord, lic);
                      return (
                        <tr key={ord.id} className="hover:bg-slate-50/70 dark:hover:bg-zinc-800/40">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900 dark:text-zinc-100">
                              {ord.customerName}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-zinc-400">
                              {ord.customerEmail}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-900 dark:text-zinc-100 flex items-center gap-1.5 flex-wrap">
                              <span>{ord.softwareName}</span>
                              {ord.orderType === 'renewal' && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-teal-500/15 text-teal-800 dark:bg-[#10d9a0]/20 dark:text-[#2ee6b8]">
                                  Renewal
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-mono text-slate-500 dark:text-zinc-400">
                              {ord.planName || 'Standard'} · {sym}{ord.amount}
                              {ord.discountAmount && ord.discountAmount > 0 && ord.originalAmount
                                ? ` (${sym}${ord.originalAmount} − ${sym}${ord.discountAmount})`
                                : ''}
                              {ord.couponCode ? ` · ${ord.couponCode}` : ''}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-xs">
                            <div className="uppercase font-bold text-slate-800 dark:text-zinc-200">
                              {ord.paymentMethod}: {ord.trxId}
                            </div>
                            <div className="text-slate-500 dark:text-zinc-400">
                              From: {ord.senderPhone}
                            </div>
                            {lic?.resubmittedTrxId && (
                              <div className="text-amber-600 dark:text-amber-400 font-semibold">
                                Resubmitted:{' '}
                                {lic.resubmittedPaymentMethod
                                  ? `${lic.resubmittedPaymentMethod.toUpperCase()} `
                                  : ''}
                                {lic.resubmittedTrxId}
                              </div>
                            )}
                            {smsDiag && (
                              <div
                                className={`mt-1 inline-block px-1.5 py-0.5 rounded text-[11px] font-sans font-semibold ${
                                  smsDiag.tone === 'error'
                                    ? 'bg-red-500/15 text-red-700 dark:text-red-400'
                                    : smsDiag.tone === 'warn'
                                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                                    : 'bg-teal-500/15 text-teal-700 dark:text-teal-400'
                                }`}
                              >
                                {smsDiag.text}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs font-semibold text-teal-700 dark:text-teal-300">
                            {ord.licenseKey || '—'}
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <div className="font-semibold text-slate-800 dark:text-zinc-200 flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>{validity.totalLabel}</span>
                            </div>
                            <div
                              className={`font-mono font-semibold mt-0.5 ${
                                validity.tone === 'expired'
                                  ? 'text-red-600 dark:text-red-400'
                                  : validity.tone === 'warn'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {validity.remainingLabel}
                            </div>
                            {validity.expiryDateStr !== '—' && (
                              <div className="text-[11px] font-mono text-slate-400">
                                Exp: {validity.expiryDateStr}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold capitalize ${
                                ord.status === 'verified'
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                                  : ord.status === 'provisional'
                                  ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                  : ord.status === 'payment_required'
                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                                  : 'bg-red-500/15 text-red-700 dark:text-red-400'
                              }`}
                            >
                              {ord.status.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1">
                              {ord.status !== 'verified' && (
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateOrderStatus(ord, 'verified')}
                                  className="p-1.5 rounded-lg text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer"
                                  title={
                                    ord.status === 'revoked'
                                      ? 'Re-verify / Reactivate License'
                                      : ord.status === 'payment_required'
                                      ? 'Unlock & Verify License'
                                      : 'Approve / Verify License'
                                  }
                                >
                                  {ord.status === 'payment_required' ? (
                                    <Unlock className="w-4 h-4" />
                                  ) : (
                                    <ShieldCheck className="w-4 h-4" />
                                  )}
                                </button>
                              )}
                              {ord.status !== 'payment_required' && ord.status !== 'revoked' && (
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateOrderStatus(ord, 'payment_required')}
                                  className="p-1.5 rounded-lg text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 cursor-pointer"
                                  title="Lock License (Payment Required)"
                                >
                                  <Lock className="w-4 h-4" />
                                </button>
                              )}
                              {ord.status !== 'revoked' && (
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateOrderStatus(ord, 'revoked')}
                                  className="p-1.5 rounded-lg text-orange-700 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-950/30 cursor-pointer"
                                  title="Revoke License (Keep Record, Block Key)"
                                >
                                  <Ban className="w-4 h-4" />
                                </button>
                              )}
                              {isOwner && (
                                <button
                                  type="button"
                                  onClick={() => setPendingDeleteOrder(ord)}
                                  className="p-1.5 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                                  title={t.admin.delete}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    });
                  })()}
                </tbody>
              </table>
            </div>
          </div>

          {/* Synced SMS Inbox Table */}
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-zinc-800">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-zinc-50">
                Received bKash / Nagad SMS Log ({smsList.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-zinc-800 text-xs font-medium text-slate-500 dark:text-zinc-400">
                    <th className="py-3 px-4">Provider</th>
                    <th className="py-3 px-4">TrxID</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Sender Phone</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Matched Key</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80">
                  {smsList.map((sms) => (
                    <tr key={sms.id}>
                      <td className="py-2.5 px-4 uppercase font-bold text-xs text-slate-800 dark:text-zinc-200">
                        {sms.provider}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-xs font-semibold text-slate-900 dark:text-zinc-100">
                        {sms.trxId}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-xs tabular-nums">৳{sms.amount}</td>
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-500 dark:text-zinc-400">
                        {sms.senderPhone || '—'}
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`text-xs font-semibold capitalize ${
                            sms.status === 'matched'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-500 dark:text-zinc-400'
                          }`}
                        >
                          {sms.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-xs text-teal-700 dark:text-teal-400">
                        {sms.matchedLicenseKey || '—'}
                      </td>
                    </tr>
                  ))}
                  {smsList.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-xs text-slate-400">
                        No SMS receipts synced yet. Forwarded SMS from Android will appear here.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Coupons Management */}
      {activeTab === 'coupons' && (
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-zinc-800 text-xs font-medium text-slate-500 dark:text-zinc-400">
                <th className="py-3.5 px-5">Code</th>
                <th className="py-3.5 px-4">Discount</th>
                <th className="py-3.5 px-4">Scope</th>
                <th className="py-3.5 px-4">Expiry</th>
                <th className="py-3.5 px-4 text-right">Usage</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80">
              {coupons.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-zinc-800/40">
                  <td className="py-3.5 px-5 font-mono font-semibold text-slate-900 dark:text-zinc-100">
                    {c.code}
                  </td>
                  <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700 dark:text-zinc-300">
                    {c.discountType === 'percentage' ? `${c.discountValue}%` : `$${c.discountValue}`}
                  </td>
                  <td className="py-3.5 px-4 text-slate-600 dark:text-zinc-400 text-xs">
                    {c.scope === 'all'
                      ? t.admin.scopeAll
                      : `${t.admin.scopeSpecific} (${c.targetSoftwareIds.length})`}
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-600 dark:text-zinc-400 tabular-nums">
                    {c.expiryDate}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-zinc-100">
                    {c.usedCount} / {c.usageLimit}
                  </td>
                  <td className="py-3.5 px-4">
                    <button
                      type="button"
                      onClick={() => toggleCouponActive(c)}
                      className={`text-xs font-medium cursor-pointer ${
                        c.active
                          ? 'text-teal-700 dark:text-teal-400'
                          : 'text-slate-400 dark:text-zinc-500'
                      }`}
                    >
                      {c.active ? t.admin.active : t.admin.inactive}
                    </button>
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    {isOwner ? (
                      <button
                        type="button"
                        onClick={() => handleDeleteCoupon(c.id)}
                        className="p-2 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                        title={t.admin.delete}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 3: Download Analytics */}
      {activeTab === 'analytics' && (
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-zinc-800 text-xs font-medium text-slate-500 dark:text-zinc-400">
                <th className="py-3.5 px-5">Software</th>
                <th className="py-3.5 px-4">Platform</th>
                <th className="py-3.5 px-4">Coupon</th>
                <th className="py-3.5 px-5 text-right">Price</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80">
              {events.map((evt) => (
                <tr key={evt.id}>
                  <td className="py-3 px-5 font-medium text-slate-900 dark:text-zinc-100">
                    {evt.softwareName}
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-zinc-400">{evt.platform}</td>
                  <td className="py-3 px-4 font-mono text-xs text-teal-700 dark:text-teal-400">
                    {evt.couponCode || '—'}
                  </td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums text-slate-900 dark:text-zinc-100">
                    {evt.finalPrice > 0 ? `$${evt.finalPrice.toFixed(2)}` : t.catalog.freeLabel}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 4: Hero Banner Management */}
      {activeTab === 'heroBanner' && (
        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-8 space-y-6">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-zinc-50 flex items-center gap-2">
              <ImageIcon className="w-5 h-5 text-teal-700 dark:text-teal-400" />
              {t.admin.heroBannerTitle}
            </h2>
            <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">
              {t.admin.heroBannerSubtitle}
            </p>
            <p className="text-xs text-teal-700 dark:text-teal-400 font-medium mt-1.5 flex items-center gap-1.5">
              <span className="inline-block w-2 h-2 rounded-full bg-teal-500" />
              {t.admin.heroBannerSizeRecommendation}
            </p>
          </div>

          {heroBannerError && (
            <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300">
              {heroBannerError}
            </div>
          )}

          {heroBannerSuccess && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 p-3 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              {t.admin.heroImageUpdated}
            </div>
          )}

          {/* Live Preview Card */}
          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              Current Live Preview
            </label>
            <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-zinc-800 aspect-16/9 max-w-2xl shadow-lg">
              {heroBannerUrl.trim() ? (
                <>
                  <img
                    src={heroBannerUrl}
                    alt="Toolpotro hero preview"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-xs text-[11px] font-mono font-medium text-white/90">
                    Custom Banner (16:9)
                  </div>
                </>
              ) : (
                <div className="w-full h-full toolpotro-pattern-dark flex flex-col items-center justify-center p-6 text-center">
                  <span className="px-3 py-1 rounded-full border border-teal-400/35 bg-teal-950/70 text-xs font-medium text-teal-300 mb-2">
                    Default Auto Mode
                  </span>
                  <p className="font-display text-base font-semibold text-white">
                    Seamless Site Doodle Pattern Active
                  </p>
                  <p className="text-xs text-slate-300 mt-1 max-w-md">
                    No custom banner image set. The homepage hero automatically matches the site&apos;s software &amp; extension pattern background.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Form Controls */}
          <form onSubmit={handleSaveHeroBanner} className="space-y-4 max-w-2xl">
            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                Image URL or Uploaded Link
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  value={heroBannerUrl}
                  onChange={(e) => setHeroBannerUrl(e.target.value)}
                  placeholder="https://... or upload below"
                  className="flex-1 h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm font-mono text-slate-900 dark:text-zinc-100"
                />
                <label className="h-10 px-4 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-zinc-700 transition-colors cursor-pointer shrink-0">
                  <Upload className="w-4 h-4" />
                  {heroBannerUploading
                    ? `Uploading ${heroBannerUploadProgress ?? 0}%`
                    : t.admin.uploadHeroImage}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={heroBannerUploading}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleHeroBannerUpload(file);
                    }}
                    className="hidden"
                  />
                </label>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Supported formats: JPG, PNG, WebP. Recommended: 1200 × 675 px (16:9).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={heroBannerSaving || heroBannerUploading}
                className="h-10 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
              >
                {heroBannerSaving ? 'Saving...' : t.admin.saveHeroImage}
              </button>

              <button
                type="button"
                disabled={heroBannerSaving || heroBannerUploading}
                onClick={handleResetHeroBanner}
                className="h-10 px-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-semibold text-slate-700 dark:text-zinc-300 inline-flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {t.admin.resetHeroImage}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Tab 5: SEO, Contact & Sitemap Settings */}
      {activeTab === 'seoSettings' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Contact & Social Profile Form */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-8 space-y-6">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-zinc-50 flex items-center gap-2">
                <Mail className="w-5 h-5 text-teal-700 dark:text-teal-400" />
                Contact &amp; Brand Identity (Footer + Google Schema)
              </h2>
              <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">
                Displayed in the public footer and embedded in Schema.org Organization metadata for Google trust signals.
              </p>
            </div>

            {contactError && (
              <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300">
                {contactError}
              </div>
            )}

            {contactSuccess && (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 p-3 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Contact &amp; social details saved successfully!
              </div>
            )}

            <form onSubmit={handleSaveContactSettings} className="space-y-4">
              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                  Support / Contact Email (Gmail)
                </label>
                <input
                  type="email"
                  required
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="obaedulhaque19@gmail.com"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm text-slate-900 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                  Facebook Page URL (Demo placeholder — update when page is created)
                </label>
                <input
                  type="url"
                  value={facebookUrl}
                  onChange={(e) => setFacebookUrl(e.target.value)}
                  placeholder="https://www.facebook.com/toolpotro"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm font-mono text-slate-900 dark:text-zinc-100"
                />
              </div>

              <button
                type="submit"
                disabled={contactSaving}
                className="h-10 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
              >
                {contactSaving ? 'Saving...' : 'Save Contact & Brand Info'}
              </button>
            </form>
          </div>

          {/* Search Engine Indexing Endpoints & Verification */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-8 space-y-5">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-50 flex items-center gap-2">
                <Globe className="w-5 h-5 text-teal-700 dark:text-teal-400" />
                Google &amp; AI Crawler Endpoints
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                Automatically updated whenever you publish, edit, or archive software packages.
              </p>
            </div>

            <div className="space-y-2.5 text-xs">
              <a
                href="/sitemap.xml"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 hover:border-teal-600/40 transition-colors"
              >
                <div>
                  <p className="font-mono font-semibold text-slate-900 dark:text-zinc-100">/sitemap.xml</p>
                  <p className="text-slate-500 dark:text-zinc-400">Dynamic XML sitemap of all active software</p>
                </div>
                <ExternalLink className="w-4 h-4 text-teal-600 shrink-0" />
              </a>

              <a
                href="/robots.txt"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 hover:border-teal-600/40 transition-colors"
              >
                <div>
                  <p className="font-mono font-semibold text-slate-900 dark:text-zinc-100">/robots.txt</p>
                  <p className="text-slate-500 dark:text-zinc-400">Allows public pages; hides /admin &amp; /api</p>
                </div>
                <ExternalLink className="w-4 h-4 text-teal-600 shrink-0" />
              </a>
            </div>

            {Object.keys(slugRedirects).length > 0 && (
              <div className="pt-3 border-t border-slate-200 dark:border-zinc-800 space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                  Active 301 Slug Redirects ({Object.keys(slugRedirects).length})
                </p>
                <div className="max-h-32 overflow-y-auto space-y-1 text-[11px] font-mono text-slate-600 dark:text-zinc-400">
                  {Object.entries(slugRedirects).map(([oldId, newId]) => (
                    <div key={oldId} className="truncate">
                      /{oldId} → /{newId}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* License Verify Management Tab */}
      {activeTab === 'licenses' && (
        <div className="space-y-6">
          {/* Live Verify API Endpoint Banner */}
          <div className="rounded-2xl border border-teal-200 dark:border-teal-900/50 bg-teal-50/60 dark:bg-teal-950/20 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 text-teal-800 dark:text-teal-300 font-semibold text-sm">
                <Server className="w-4 h-4 shrink-0" />
                <span>License Verification Endpoint</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-zinc-400">
                Use this URL inside your desktop/mobile apps with <span className="font-mono">key</span>, <span className="font-mono">softwareId</span>, and <span className="font-mono">deviceId</span>. Responses stay cached in RAM for 24 hours and refresh instantly on any edit, revoke, or device reset.
              </p>
              <div className="pt-1 flex flex-wrap items-center gap-2">
                <code className="px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-teal-200 dark:border-teal-800/70 font-mono text-xs text-slate-800 dark:text-zinc-100 break-all">
                  {`${window.location.origin}/api/license/verify`}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard
                      .writeText(`${window.location.origin}/api/license/verify`)
                      .then(() => {
                        setCopiedVerifyUrl(true);
                        setTimeout(() => setCopiedVerifyUrl(false), 1800);
                      })
                      .catch(() => {});
                  }}
                  className="h-8 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedVerifyUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedVerifyUrl ? 'Copied' : 'Copy URL'}</span>
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={clearingLicenseCache}
              onClick={() => void handleManualClearLicenseCache()}
              className="h-9 px-3.5 rounded-xl border border-teal-300 dark:border-teal-800 bg-white dark:bg-zinc-900 hover:bg-teal-50 dark:hover:bg-zinc-800 text-teal-800 dark:text-teal-300 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 self-start lg:self-center cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${clearingLicenseCache ? 'animate-spin' : ''}`} />
              <span>{clearingLicenseCache ? 'Clearing...' : 'Refresh Cache'}</span>
            </button>
          </div>

          {licenseFeedback && (
            <div
              className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-center gap-2 ${
                licenseFeedback.type === 'success'
                  ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                  : 'border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
              }`}
            >
              {licenseFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{licenseFeedback.message}</span>
            </div>
          )}

          {/* License Summary Stats */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-1">
              <p className="text-xs text-slate-500 dark:text-zinc-400">Total Keys</p>
              <p className="font-mono text-2xl font-bold text-slate-900 dark:text-zinc-50 tabular-nums">
                {licenseSummaryStats.total}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-1">
              <p className="text-xs text-emerald-700 dark:text-emerald-400">Active Verified</p>
              <p className="font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {licenseSummaryStats.verified}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-1">
              <p className="text-xs text-amber-700 dark:text-amber-400">Provisional</p>
              <p className="font-mono text-2xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                {licenseSummaryStats.provisional}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-1">
              <p className="text-xs text-red-600 dark:text-red-400">Expired / Revoked</p>
              <p className="font-mono text-2xl font-bold text-red-600 dark:text-red-400 tabular-nums">
                {licenseSummaryStats.expiredOrRevoked}
              </p>
            </div>
          </div>

          {/* Search & Status Filters */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={licenseSearch}
                onChange={(e) => setLicenseSearch(e.target.value)}
                placeholder="Search key, software ID, TrxID, order, phone..."
                className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'verified', label: 'Verified' },
                  { id: 'provisional', label: 'Provisional' },
                  { id: 'payment_required', label: 'Payment Req' },
                  { id: 'expired', label: 'Expired' },
                  { id: 'revoked', label: 'Revoked' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLicenseStatusFilter(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap border cursor-pointer transition-colors ${
                    licenseStatusFilter === opt.id
                      ? 'bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-slate-900 dark:border-zinc-100'
                      : 'bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Licenses Table */}
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[920px]">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-950/60 text-[11px] font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wide">
                    <th className="py-3 px-4">License Key</th>
                    <th className="py-3 px-4">Software &amp; ID</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Validity / Extend</th>
                    <th className="py-3 px-4">Devices &amp; Transfers</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80 text-xs">
                  {filteredLicenses.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 px-4 text-center text-slate-500 dark:text-zinc-400">
                        No license keys match your filter.
                      </td>
                    </tr>
                  ) : (
                    filteredLicenses.map((lic) => {
                      const docId = lic.id || lic.licenseKey;
                      const isBusy = licenseActionBusyId === docId;
                      const expiresAtMs = Number(lic.expiresAtMs || 0);
                      const isExpired = expiresAtMs > 0 && expiresAtMs <= Date.now();
                      const daysLeft =
                        expiresAtMs > 0
                          ? Math.ceil((expiresAtMs - Date.now()) / 86400000)
                          : null;
                      const boundCount = Array.isArray(lic.boundDevices)
                        ? lic.boundDevices.length
                        : 0;
                      const maxDevices = Math.max(1, Number(lic.maxDevices || 1));
                      const { maxTransfers, used: usedTransfers } = getEffectiveTransferStats(lic);
                      const linkedOrder = orders.find((o) => o.orderId === lic.orderId);

                      return (
                        <tr
                          key={docId}
                          className="hover:bg-slate-50/60 dark:hover:bg-zinc-800/30 transition-colors"
                        >
                          <td className="py-3.5 px-4 align-top">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-bold text-slate-900 dark:text-zinc-100 select-all">
                                {lic.licenseKey}
                              </span>
                              <button
                                type="button"
                                onClick={() => copyLicenseToken(lic.licenseKey, `key-${docId}`)}
                                title="Copy License Key"
                                className="p-1 rounded-md text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                              >
                                {copiedKeyId === `key-${docId}` ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                            <div className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400 space-y-0.5">
                              {linkedOrder?.customerName && (
                                <p className="truncate max-w-[200px]">{linkedOrder.customerName}</p>
                              )}
                              <p className="font-mono">Trx: {lic.trxId}</p>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 align-top">
                            <p className="font-semibold text-slate-900 dark:text-zinc-100">
                              {lic.softwareName}
                            </p>
                            <div className="mt-1 flex items-center gap-1.5">
                              <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300">
                                {lic.softwareId}
                              </span>
                              <button
                                type="button"
                                onClick={() => copyLicenseToken(lic.softwareId, `sw-${docId}`)}
                                title="Copy Software ID"
                                className="p-1 rounded-md text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                              >
                                {copiedKeyId === `sw-${docId}` ? (
                                  <Check className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            </div>
                            {lic.planName && (
                              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                                {lic.planName}
                              </p>
                            )}
                          </td>

                          <td className="py-3.5 px-4 align-top">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                                lic.status === 'revoked'
                                  ? 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                                  : isExpired
                                  ? 'bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300'
                                  : lic.status === 'verified'
                                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                  : lic.status === 'provisional'
                                  ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                                  : 'bg-slate-200 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300'
                              }`}
                            >
                              {lic.status === 'revoked'
                                ? 'Revoked'
                                : isExpired
                                ? 'Expired'
                                : lic.status === 'verified'
                                ? 'Verified'
                                : lic.status === 'provisional'
                                ? 'Provisional'
                                : 'Payment Req'}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 align-top">
                            <div className="space-y-1">
                              <p className="font-medium text-slate-800 dark:text-zinc-200 flex items-center gap-1.5">
                                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                                <span>
                                  {expiresAtMs === 0
                                    ? 'Lifetime'
                                    : new Date(expiresAtMs).toLocaleDateString(undefined, {
                                        year: 'numeric',
                                        month: 'short',
                                        day: 'numeric',
                                      })}
                                </span>
                              </p>
                              <p
                                className={`text-[11px] font-mono ${
                                  expiresAtMs === 0
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : isExpired
                                    ? 'text-red-600 dark:text-red-400'
                                    : daysLeft !== null && daysLeft <= 7
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-slate-500 dark:text-zinc-400'
                                }`}
                              >
                                {expiresAtMs === 0
                                  ? 'No expiry'
                                  : isExpired
                                  ? `Expired ${Math.abs(daysLeft || 0)}d ago`
                                  : `${daysLeft}d left`}
                              </p>
                              {expiresAtMs > 0 && (
                                <div className="flex items-center gap-1 pt-0.5">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleExtendLicenseDays(lic, 30)}
                                    className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 hover:bg-teal-100 dark:hover:bg-teal-950/60 text-slate-700 dark:text-zinc-300 hover:text-teal-800 dark:hover:text-teal-300 text-[10px] font-semibold cursor-pointer disabled:opacity-50"
                                  >
                                    +30d
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleExtendLicenseDays(lic, 365)}
                                    className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 hover:bg-teal-100 dark:hover:bg-teal-950/60 text-slate-700 dark:text-zinc-300 hover:text-teal-800 dark:hover:text-teal-300 text-[10px] font-semibold cursor-pointer disabled:opacity-50"
                                  >
                                    +1y
                                  </button>
                                </div>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 align-top">
                            <div className="space-y-1">
                              <p className="font-mono text-slate-800 dark:text-zinc-200 flex items-center gap-1.5">
                                <Laptop className="w-3.5 h-3.5 text-slate-400" />
                                <span>
                                  {boundCount}/{maxDevices} devices
                                </span>
                              </p>
                              <p className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
                                Shifts (30d): {usedTransfers}/{maxTransfers}
                              </p>
                              <button
                                type="button"
                                disabled={isBusy || (boundCount === 0 && usedTransfers === 0)}
                                onClick={() => void handleResetLicenseDevices(lic)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-200 dark:border-zinc-700 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-slate-700 dark:text-zinc-300 hover:text-amber-800 dark:hover:text-amber-300 text-[10px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Reset Devices</span>
                              </button>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 align-top text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              {lic.status !== 'verified' && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleToggleLicenseStatus(lic, 'verified')}
                                  className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  <span>Verify</span>
                                </button>
                              )}
                              {lic.status !== 'revoked' && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleToggleLicenseStatus(lic, 'revoked')}
                                  className="h-8 px-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 text-red-700 dark:text-red-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>Revoke</span>
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => openEditLicenseModal(lic)}
                                className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Edit License Modal */}
      {editingLicense && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-zinc-800">
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-zinc-50">
                  Manage License
                </h3>
                <p className="font-mono text-xs text-teal-700 dark:text-teal-400 truncate">
                  {editingLicense.licenseKey}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingLicense(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveLicenseEdit} className="p-6 space-y-4">
              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-zinc-400">
                  Status
                </label>
                <select
                  value={licenseEditForm.status}
                  onChange={(e) =>
                    setLicenseEditForm({
                      ...licenseEditForm,
                      status: e.target.value as LicenseStatus,
                    })
                  }
                  className="mt-1 w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm"
                >
                  <option value="verified">Verified (Active)</option>
                  <option value="provisional">Provisional</option>
                  <option value="payment_required">Payment Required</option>
                  <option value="revoked">Revoked (Blocked)</option>
                </select>
              </div>

              <div className="space-y-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60 p-3.5">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={licenseEditForm.isLifetime}
                    onChange={(e) =>
                      setLicenseEditForm({ ...licenseEditForm, isLifetime: e.target.checked })
                    }
                    className="rounded border-slate-300 text-teal-700"
                  />
                  <span>Lifetime (No Expiry)</span>
                </label>

                {!licenseEditForm.isLifetime && (
                  <div className="space-y-2 pt-1">
                    <input
                      type="date"
                      required
                      value={licenseEditForm.expiryDate}
                      onChange={(e) =>
                        setLicenseEditForm({ ...licenseEditForm, expiryDate: e.target.value })
                      }
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-sm font-mono"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {[30, 90, 365].map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => {
                            const curr = new Date(`${licenseEditForm.expiryDate}T00:00:00`).getTime();
                            const base = Number.isFinite(curr) && curr > Date.now() ? curr : Date.now();
                            const nextStr = new Date(base + d * 86400000).toISOString().slice(0, 10);
                            setLicenseEditForm({ ...licenseEditForm, expiryDate: nextStr });
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-[11px] font-semibold text-slate-700 dark:text-zinc-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 cursor-pointer"
                        >
                          +{d}d
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-zinc-400">
                    Max Devices
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    value={licenseEditForm.maxDevices}
                    onChange={(e) =>
                      setLicenseEditForm({
                        ...licenseEditForm,
                        maxDevices: Number(e.target.value),
                      })
                    }
                    className="mt-1 w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-zinc-400">
                    Transfers / 30d
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={licenseEditForm.maxTransfersPerMonth}
                    onChange={(e) =>
                      setLicenseEditForm({
                        ...licenseEditForm,
                        maxTransfersPerMonth: Number(e.target.value),
                      })
                    }
                    className="mt-1 w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const target = editingLicense;
                    await handleResetLicenseDevices(target);
                    setEditingLicense(null);
                  }}
                  className="h-10 px-3.5 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Devices</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingLicense(null)}
                    className="h-10 px-4 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-300 cursor-pointer"
                  >
                    {t.admin.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={savingLicenseEdit}
                    className="h-10 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {savingLicenseEdit ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Owner-Only Team (Moderators) & Secret Audit Logs Tab */}
      {isOwner && activeTab === 'team' && (
        <div className="space-y-6">
          {modFeedback && (
            <div
              className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-center gap-2 ${
                modFeedback.type === 'success'
                  ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                  : 'border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
              }`}
            >
              {modFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{modFeedback.message}</span>
            </div>
          )}

          {/* Top Row: Permanent Owners + Add Moderator Form */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Permanent Owners Card */}
            <div className="lg:col-span-5 rounded-2xl border border-teal-200 dark:border-teal-900/50 bg-teal-50/50 dark:bg-teal-950/20 p-6 space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-50 flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-teal-700 dark:text-teal-400" />
                  Permanent Owners
                </h2>
                <p className="text-xs text-slate-600 dark:text-zinc-400 mt-1">
                  Both verified Google accounts have identical full Owner access. Moderators can never remove, modify, or view Owner settings.
                </p>
              </div>
              <div className="space-y-2">
                {OWNER_EMAILS.map((ownerMail) => (
                  <div
                    key={ownerMail}
                    className="flex items-center justify-between gap-2 rounded-xl border border-teal-200/80 dark:border-teal-800/60 bg-white dark:bg-zinc-900 px-3.5 py-2.5 text-xs"
                  >
                    <span className="font-mono font-semibold text-slate-900 dark:text-zinc-100 truncate">
                      {ownerMail}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300 text-[10px] font-bold shrink-0">
                      OWNER
                    </span>
                  </div>
                ))}
              </div>
              <div className="rounded-xl border border-slate-200/70 dark:border-zinc-800 bg-white/80 dark:bg-zinc-900/70 p-3 text-[11px] text-slate-600 dark:text-zinc-400 space-y-1">
                <p className="font-semibold text-slate-800 dark:text-zinc-200">Moderator Permissions:</p>
                <p>Allowed: Add/edit/archive apps, verify/revoke orders &amp; licenses, extend/reset devices, sync SMS, create/toggle coupons.</p>
                <p>Blocked: Permanent deletes, GitHub file deletes, bKash/Nagad numbers, Hero/SEO settings, Team &amp; Audit Logs, Google Sign-In.</p>
              </div>
            </div>

            {/* Add Moderator Form */}
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-50 flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-teal-700 dark:text-teal-400" />
                  Add Moderator (Email &amp; Password Only)
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                  Create unlimited moderator logins. Moderators MUST sign in with Email &amp; Password — Google Sign-In is blocked for them.
                </p>
              </div>
              <form onSubmit={handleCreateModerator} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-zinc-400">
                    Name (optional)
                  </label>
                  <input
                    type="text"
                    value={modForm.displayName}
                    onChange={(e) => setModForm({ ...modForm, displayName: e.target.value })}
                    placeholder="Rahim"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-zinc-400">
                    Moderator Email
                  </label>
                  <input
                    type="email"
                    required
                    value={modForm.email}
                    onChange={(e) => setModForm({ ...modForm, email: e.target.value })}
                    placeholder="mod@gmail.com"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-zinc-400">
                    Password (min 6)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={modForm.password}
                    onChange={(e) => setModForm({ ...modForm, password: e.target.value })}
                    placeholder="••••••••"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm"
                  />
                </div>
                <div className="sm:col-span-3 flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={modSubmitting}
                    className="h-10 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{modSubmitting ? 'Creating...' : 'Create Moderator'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Moderators List */}
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-zinc-50 flex items-center gap-2">
                <Users className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                Active &amp; Disabled Moderators ({moderators.length})
              </h3>
            </div>
            {moderators.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-zinc-400">
                No moderators added yet. Create one using the form above.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-zinc-800/80">
                {moderators.map((mod) => {
                  const isBusy = busyModUid === mod.uid;
                  return (
                    <div
                      key={mod.uid}
                      className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-900 dark:text-zinc-100">
                            {mod.displayName || 'Moderator'}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              mod.active
                                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                : 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                            }`}
                          >
                            {mod.active ? 'Active' : 'Disabled'}
                          </span>
                        </div>
                        <p className="font-mono text-slate-600 dark:text-zinc-400 truncate">
                          {mod.email}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {resetPwUid === mod.uid ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="password"
                              value={resetPwValue}
                              onChange={(e) => setResetPwValue(e.target.value)}
                              placeholder="New password"
                              className="h-8 w-36 px-2.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 text-xs"
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleResetModeratorPassword(mod)}
                              className="h-8 px-2.5 rounded-lg bg-teal-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setResetPwUid(null);
                                setResetPwValue('');
                              }}
                              className="h-8 px-2 rounded-lg border border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-400 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setResetPwUid(mod.uid);
                              setResetPwValue('');
                            }}
                            className="h-8 px-3 rounded-lg border border-slate-200 dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-300 font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <KeyRound className="w-3 h-3" />
                            <span>Reset Password</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleModeratorActive(mod)}
                          className={`h-8 px-3 rounded-lg border font-semibold cursor-pointer disabled:opacity-50 ${
                            mod.active
                              ? 'border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                              : 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {mod.active ? 'Disable' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleRemoveModerator(mod)}
                          className="h-8 px-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Silent Moderator Activity Log (Owner Only) */}
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-zinc-50 flex items-center gap-2">
                  <History className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                  Silent Moderator Activity Log ({auditLogs.length})
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Hidden from moderators — they cannot read, edit, or delete these entries. Restore any unwanted change in one click.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {(['all', 'unreviewed', 'reviewed'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setAuditFilter(f)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer capitalize ${
                      auditFilter === f
                        ? 'bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-slate-900 dark:border-zinc-100'
                        : 'bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-zinc-800'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            {(() => {
              const visibleLogs = auditLogs.filter((l) => {
                if (auditFilter === 'unreviewed') return !l.reviewed;
                if (auditFilter === 'reviewed') return l.reviewed;
                return true;
              });
              if (visibleLogs.length === 0) {
                return (
                  <div className="p-10 text-center text-xs text-slate-500 dark:text-zinc-400">
                    No moderator activity recorded in this filter.
                  </div>
                );
              }
              return (
                <div className="divide-y divide-slate-100 dark:divide-zinc-800/80 text-xs">
                  {visibleLogs.map((log) => {
                    const isExpanded = expandedLogId === log.id;
                    const isBusy = busyLogId === log.id;
                    const createdDate =
                      log.createdAt &&
                      typeof log.createdAt === 'object' &&
                      'toDate' in log.createdAt
                        ? (log.createdAt as { toDate: () => Date }).toDate().toLocaleString()
                        : 'Just now';
                    const canRestore = Boolean(
                      log.beforeJson ||
                        log.action === 'software_create' ||
                        log.action === 'coupon_create'
                    );

                    return (
                      <div key={log.id} className="p-4 sm:px-6 space-y-2.5">
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-800 dark:text-zinc-200 font-semibold text-[11px]">
                                {log.action}
                              </span>
                              <span className="font-semibold text-slate-900 dark:text-zinc-100">
                                {log.targetLabel}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  log.restoredAtMs
                                    ? 'bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300'
                                    : log.reviewed
                                    ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                                }`}
                              >
                                {log.restoredAtMs
                                  ? 'Restored'
                                  : log.reviewed
                                  ? 'Confirmed'
                                  : 'Unreviewed'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                              By <span className="font-mono">{log.actorEmail}</span> · {createdDate}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {(log.beforeJson || log.afterJson) && (
                              <button
                                type="button"
                                onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                                className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-300 font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>{isExpanded ? 'Hide' : 'Details'}</span>
                              </button>
                            )}
                            {canRestore && !log.restoredAtMs && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleRestoreAuditLog(log)}
                                className="h-8 px-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Restore / Undo</span>
                              </button>
                            )}
                            {!log.reviewed && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleMarkLogReviewed(log)}
                                className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Confirm</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDeleteAuditLog(log)}
                              className="h-8 px-2.5 rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 cursor-pointer disabled:opacity-50"
                              title="Delete log"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                            {log.beforeJson && (
                              <div className="space-y-1">
                                <p className="text-[10px] font-bold uppercase text-slate-500">
                                  Before
                                </p>
                                <pre className="p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-[11px] font-mono overflow-x-auto max-h-56">
                                  {(() => {
                                    try {
                                      return JSON.stringify(JSON.parse(log.beforeJson), null, 2);
                                    } catch {
                                      return log.beforeJson;
                                    }
                                  })()}
                                </pre>
                              </div>
                            )}
                            {log.afterJson && (
                              <div className="space-y-1">
                                <p className="text-[10px] font-bold uppercase text-slate-500">
                                  After
                                </p>
                                <pre className="p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-[11px] font-mono overflow-x-auto max-h-56">
                                  {(() => {
                                    try {
                                      return JSON.stringify(JSON.parse(log.afterJson), null, 2);
                                    } catch {
                                      return log.afterJson;
                                    }
                                  })()}
                                </pre>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Owner & Moderator Reviews Management Tab */}
      {activeTab === 'reviews' && user && (
        <AdminReviewsTab
          getAuthToken={() => user.getIdToken()}
          softwareList={softwareList}
          onLogModeratorAction={logModeratorAction}
        />
      )}

      {/* Software Add/Edit Modal */}
      {showSoftwareModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 lg:p-6">
          <div className="w-full max-w-7xl h-[92vh] max-h-[94vh] flex flex-col rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden shadow-xl">
            <div className="flex items-center justify-between px-6 sm:px-8 py-4 border-b border-slate-200 dark:border-zinc-800 shrink-0">
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-zinc-50">
                {editingId ? t.admin.editSoftware : t.admin.addSoftware}
              </h2>
              <button
                type="button"
                onClick={closeSoftwareModal}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSoftware} className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-5">
              {githubConfigured === false && (
                <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-300">
                  GitHub Releases upload requires <span className="font-mono">GITHUB_TOKEN</span>, <span className="font-mono">GITHUB_REPO_OWNER</span>, and <span className="font-mono">GITHUB_REPO_NAME</span> in your server environment variables (Render / <span className="font-mono">.env</span>).
                </div>
              )}

              {uploadError && (
                <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300">
                  {uploadError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-zinc-400">Name</label>
                  <input
                    required
                    value={softwareForm.name}
                    onChange={(e) => setSoftwareForm({ ...softwareForm, name: e.target.value })}
                    placeholder="PotroSync Studio"
                    className="mt-1 w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-zinc-400">Slug (ID)</label>
                  <input
                    required
                    value={softwareForm.slug}
                    onChange={(e) => setSoftwareForm({ ...softwareForm, slug: e.target.value })}
                    placeholder="potro-sync-desktop"
                    className="mt-1 w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm font-mono"
                  />
                  {editingId && cleanSlugPreview && cleanSlugPreview !== editingId && (
                    <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-400">
                      Old URL /software/{editingId} will auto-redirect (301) to /software/{cleanSlugPreview}.
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-zinc-400">Tagline</label>
                <input
                  required
                  value={softwareForm.tagline}
                  onChange={(e) => setSoftwareForm({ ...softwareForm, tagline: e.target.value })}
                  className="mt-1 w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-zinc-400">Description</label>
                <textarea
                  required
                  rows={3}
                  value={softwareForm.description}
                  onChange={(e) => setSoftwareForm({ ...softwareForm, description: e.target.value })}
                  className="mt-1 w-full p-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-zinc-400">Category</label>
                  <select
                    value={softwareForm.category}
                    onChange={(e) =>
                      setSoftwareForm({ ...softwareForm, category: e.target.value as SoftwareCategory })
                    }
                    className="mt-1 w-full h-10 px-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm"
                  >
                    <option value="desktop">Desktop</option>
                    <option value="android">Android</option>
                    <option value="extension">Extension</option>
                    <option value="utility">Utility</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-zinc-400">Platform</label>
                  <select
                    value={softwareForm.platform}
                    onChange={(e) =>
                      setSoftwareForm({ ...softwareForm, platform: e.target.value as SoftwarePlatform })
                    }
                    className="mt-1 w-full h-10 px-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm"
                  >
                    <option value="Windows">Windows</option>
                    <option value="Android">Android</option>
                    <option value="Chrome">Chrome</option>
                    <option value="macOS">macOS</option>
                    <option value="Cross-Platform">Cross-Platform</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-zinc-400">Format</label>
                  <select
                    value={softwareForm.fileType}
                    onChange={(e) =>
                      setSoftwareForm({ ...softwareForm, fileType: e.target.value as SoftwareFileType })
                    }
                    className="mt-1 w-full h-10 px-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm"
                  >
                    <option value=".exe">.exe</option>
                    <option value=".zip">.zip</option>
                    <option value=".apk">.apk</option>
                    <option value="Store Link">Store Link</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-zinc-400">
                    Base Price ({softwareForm.currency})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    disabled={softwareForm.pricingMode === 'free'}
                    value={softwareForm.pricingMode === 'free' ? 0 : softwareForm.price}
                    onChange={(e) => setSoftwareForm({ ...softwareForm, price: Number(e.target.value) })}
                    className="mt-1 w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm font-mono disabled:opacity-50"
                  />
                </div>
              </div>

              {/* Pricing Mode, Currency, License & Subscription Packages Builder */}
              <div className="space-y-3 rounded-xl border border-slate-200 dark:border-zinc-800 p-4 bg-slate-50/70 dark:bg-zinc-950/60">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs font-medium text-slate-600 dark:text-zinc-400">
                      Pricing Model
                    </label>
                    <select
                      value={softwareForm.pricingMode}
                      onChange={(e) => {
                        const mode = e.target.value as SoftwarePricingMode;
                        setSoftwareForm({
                          ...softwareForm,
                          pricingMode: mode,
                          generateLicenseKey: mode !== 'free',
                        });
                      }}
                      className="mt-1 w-full h-10 px-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-medium"
                    >
                      <option value="free">100% Free Download</option>
                      <option value="paid_download">Paid Before Download</option>
                      <option value="freemium_license">Free Download + Paid In-App License</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-slate-600 dark:text-zinc-400">
                      Currency
                    </label>
                    <select
                      value={softwareForm.currency}
                      onChange={(e) =>
                        setSoftwareForm({ ...softwareForm, currency: e.target.value as CurrencyCode })
                      }
                      className="mt-1 w-full h-10 px-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-mono"
                    >
                      <option value="BDT">BDT (৳)</option>
                      <option value="USD">USD ($)</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-xs font-medium text-slate-600 dark:text-zinc-400">
                        Grace (Hrs)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="168"
                        step="0.5"
                        value={softwareForm.gracePeriodHours}
                        onChange={(e) =>
                          setSoftwareForm({
                            ...softwareForm,
                            gracePeriodHours: Number(e.target.value),
                          })
                        }
                        className="mt-1 w-full h-10 px-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-600 dark:text-zinc-400">
                        Max Devices
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="50"
                        value={softwareForm.maxDevices}
                        onChange={(e) =>
                          setSoftwareForm({
                            ...softwareForm,
                            maxDevices: Number(e.target.value),
                          })
                        }
                        className="mt-1 w-full h-10 px-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label
                        className="text-xs font-medium text-slate-600 dark:text-zinc-400"
                        title="Max device transfers allowed per rolling 30 days"
                      >
                        Shifts / 30d
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={softwareForm.maxTransfersPerMonth}
                        onChange={(e) =>
                          setSoftwareForm({
                            ...softwareForm,
                            maxTransfersPerMonth: Number(e.target.value),
                          })
                        }
                        className="mt-1 w-full h-10 px-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-mono"
                      />
                    </div>
                  </div>
                </div>

                {softwareForm.pricingMode !== 'free' && (
                  <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-zinc-800">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                        Subscription Packages ({softwareForm.plans.length}/8)
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: '+ 1 Year', name: 'Standard', days: 365, price: 499, tag: '' as PlanHighlightTag },
                          { label: '+ 2 Years', name: 'Pro', days: 730, price: 899, tag: 'most_popular' as PlanHighlightTag },
                          { label: '+ Lifetime', name: 'Lifetime', days: 0, price: 1499, tag: 'best_value' as PlanHighlightTag },
                        ].map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            disabled={softwareForm.plans.length >= 8}
                            onClick={() =>
                              setSoftwareForm((prev) => ({
                                ...prev,
                                plans: [
                                  ...prev.plans,
                                  {
                                    id: `plan_${Date.now()}_${prev.plans.length + 1}`,
                                    name: preset.name,
                                    durationDays: preset.days,
                                    price: preset.price,
                                    badge: '',
                                    highlightTag: preset.tag,
                                    description: '',
                                  },
                                ],
                              }))
                            }
                            className="px-2.5 py-1 rounded-lg bg-slate-200/80 dark:bg-zinc-800 text-[11px] font-semibold text-slate-800 dark:text-zinc-200 hover:bg-teal-600 hover:text-white transition-colors cursor-pointer disabled:opacity-40"
                          >
                            {preset.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          disabled={softwareForm.plans.length >= 8}
                          onClick={() =>
                            setSoftwareForm((prev) => ({
                              ...prev,
                              plans: [
                                ...prev.plans,
                                {
                                  id: `plan_${Date.now()}_${prev.plans.length + 1}`,
                                  name: getDefaultPlanName(prev.plans.length),
                                  durationDays: 30,
                                  price: 100,
                                  badge: '',
                                  highlightTag: '',
                                  description: '',
                                },
                              ],
                            }))
                          }
                          className="px-2.5 py-1 rounded-lg bg-teal-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-40"
                        >
                          + Add Plan
                        </button>
                      </div>
                    </div>

                    {softwareForm.plans.length === 0 ? (
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        No package tiers added yet. Uses Base Price above, or click preset buttons to add Basic / Standard / Premium / Lifetime plans.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {softwareForm.plans.map((plan, idx) => {
                          const selectedPreset = PLAN_TIER_PRESETS.find(
                            (preset) => preset.toLowerCase() === plan.name.trim().toLowerCase()
                          );
                          return (
                            <div
                              key={plan.id}
                              className="space-y-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3"
                            >
                              {/* Row 1: Tier Preset, Plan Name, Duration, Delete */}
                              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                                <div className="sm:col-span-3">
                                  <label className="block text-[10px] font-medium text-slate-500 dark:text-zinc-400 mb-0.5">
                                    Tier Preset
                                  </label>
                                  <select
                                    value={selectedPreset || '__custom__'}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      if (val === '__custom__') return;
                                      const next = [...softwareForm.plans];
                                      next[idx] = { ...plan, name: val };
                                      setSoftwareForm({ ...softwareForm, plans: next });
                                    }}
                                    className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-xs font-medium"
                                  >
                                    {PLAN_TIER_PRESETS.map((tier) => (
                                      <option key={tier} value={tier}>
                                        {tier}
                                      </option>
                                    ))}
                                    <option value="__custom__">Custom...</option>
                                  </select>
                                </div>
                                <div className="sm:col-span-5">
                                  <label className="block text-[10px] font-medium text-slate-500 dark:text-zinc-400 mb-0.5">
                                    Plan Name (Shown to Buyers)
                                  </label>
                                  <input
                                    type="text"
                                    value={plan.name}
                                    onChange={(e) => {
                                      const next = [...softwareForm.plans];
                                      next[idx] = { ...plan, name: e.target.value };
                                      setSoftwareForm({ ...softwareForm, plans: next });
                                    }}
                                    placeholder="e.g. Basic, Platinum, Diamond"
                                    className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-xs font-semibold"
                                  />
                                </div>
                                <div className="sm:col-span-3">
                                  <label className="block text-[10px] font-medium text-slate-500 dark:text-zinc-400 mb-0.5">
                                    Days (0 = Lifetime)
                                  </label>
                                  <input
                                    type="number"
                                    min="0"
                                    value={plan.durationDays}
                                    onChange={(e) => {
                                      const next = [...softwareForm.plans];
                                      next[idx] = { ...plan, durationDays: Number(e.target.value) };
                                      setSoftwareForm({ ...softwareForm, plans: next });
                                    }}
                                    placeholder="30"
                                    title="Duration in Days (0 = Lifetime)"
                                    className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-xs font-mono"
                                  />
                                </div>
                                <div className="sm:col-span-1 flex items-end justify-end sm:pt-4">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSoftwareForm({
                                        ...softwareForm,
                                        plans: softwareForm.plans.filter((_, i) => i !== idx),
                                      })
                                    }
                                    className="h-8 w-8 flex items-center justify-center rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                                    aria-label="Remove plan"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              {/* Row 2: Price, Strike-Through Old Price, Highlight Tag, Optional Short Badge */}
                              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                                <div className="sm:col-span-3">
                                  <label className="block text-[10px] font-medium text-slate-500 dark:text-zinc-400 mb-0.5">
                                    Price
                                  </label>
                                  <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={plan.price}
                                    onChange={(e) => {
                                      const next = [...softwareForm.plans];
                                      next[idx] = { ...plan, price: Number(e.target.value) };
                                      setSoftwareForm({ ...softwareForm, plans: next });
                                    }}
                                    placeholder="30"
                                    className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-xs font-mono"
                                  />
                                </div>
                                <div className="sm:col-span-3">
                                  <label className="block text-[10px] font-medium text-slate-500 dark:text-zinc-400 mb-0.5">
                                    Old Price (Strike)
                                  </label>
                                  <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={
                                      typeof plan.compareAtPrice === 'number' &&
                                      plan.compareAtPrice > 0
                                        ? plan.compareAtPrice
                                        : ''
                                    }
                                    onChange={(e) => {
                                      const raw = e.target.value;
                                      const next = [...softwareForm.plans];
                                      next[idx] = {
                                        ...plan,
                                        compareAtPrice: raw === '' ? undefined : Number(raw),
                                      };
                                      setSoftwareForm({ ...softwareForm, plans: next });
                                    }}
                                    placeholder="e.g. 100 (optional)"
                                    title="Optional display-only crossed-out original price shown beside the current price"
                                    className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-xs font-mono"
                                  />
                                </div>
                                <div className="sm:col-span-3">
                                  <label className="block text-[10px] font-medium text-slate-500 dark:text-zinc-400 mb-0.5">
                                    Highlight Tag
                                  </label>
                                  <select
                                    value={plan.highlightTag || ''}
                                    onChange={(e) => {
                                      const val = e.target.value as PlanHighlightTag;
                                      const next = [...softwareForm.plans];
                                      next[idx] = { ...plan, highlightTag: val };
                                      setSoftwareForm({ ...softwareForm, plans: next });
                                    }}
                                    title="Optional top ribbon tag (you can enable it on one or multiple plans)"
                                    className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-xs"
                                  >
                                    <option value="">None</option>
                                    {PLAN_HIGHLIGHT_OPTIONS.map((opt) => (
                                      <option key={opt.value} value={opt.value}>
                                        {opt.labels.en}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div className="sm:col-span-3">
                                  {(() => {
                                    const autoPct = getPlanDiscountPercent(plan);
                                    const hasCustomBadge = Boolean((plan.badge || '').trim());
                                    return (
                                      <>
                                        <div className="flex items-center justify-between gap-1 mb-0.5">
                                          <label className="text-[10px] font-medium text-slate-500 dark:text-zinc-400 truncate">
                                            Small Badge
                                          </label>
                                          {!hasCustomBadge && autoPct > 0 && (
                                            <span className="text-[9px] font-mono font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                                              Auto: SAVE {autoPct}%
                                            </span>
                                          )}
                                        </div>
                                        <input
                                          type="text"
                                          value={plan.badge || ''}
                                          onChange={(e) => {
                                            const next = [...softwareForm.plans];
                                            next[idx] = { ...plan, badge: e.target.value };
                                            setSoftwareForm({ ...softwareForm, plans: next });
                                          }}
                                          placeholder={
                                            autoPct > 0
                                              ? `Auto: SAVE ${autoPct}%`
                                              : 'Auto SAVE % (optional)'
                                          }
                                          className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-xs"
                                        />
                                      </>
                                    );
                                  })()}
                                </div>
                              </div>

                              {/* Row 3: Multi-line Features */}
                              <textarea
                                rows={2}
                                value={plan.description || ''}
                                onChange={(e) => {
                                  const next = [...softwareForm.plans];
                                  next[idx] = { ...plan, description: e.target.value };
                                  setSoftwareForm({ ...softwareForm, plans: next });
                                }}
                                placeholder="Plan features / benefits (1 per line, e.g. 2 Devices, Priority Support, Free Updates)"
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-xs resize-y leading-relaxed"
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-zinc-400">Version</label>
                  <input
                    required
                    value={softwareForm.version}
                    onChange={(e) => setSoftwareForm({ ...softwareForm, version: e.target.value })}
                    className="mt-1 w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-zinc-400">
                    File Size (Auto-detected on upload)
                  </label>
                  <input
                    required
                    value={softwareForm.fileSize}
                    onChange={(e) => setSoftwareForm({ ...softwareForm, fileSize: e.target.value })}
                    className="mt-1 w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm font-mono"
                  />
                </div>
              </div>

              {/* Direct Package Upload to Firebase Storage */}
              <div className="space-y-2 rounded-xl border border-slate-200 dark:border-zinc-800 p-4 bg-slate-50/70 dark:bg-zinc-950/60">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                    <FileArchive className="w-4 h-4 text-teal-600" />
                    Upload Software File (.exe, .apk, .zip) to GitHub Releases
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold cursor-pointer hover:opacity-90">
                    <Upload className="w-3.5 h-3.5" />
                    Choose File
                    <input
                      type="file"
                      accept=".exe,.apk,.zip,.msi,.dmg"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handlePackageUpload(file);
                      }}
                    />
                  </label>
                </div>

                {packageUploadProgress !== null && (
                  <div className="space-y-1">
                    <div className="h-1.5 w-full bg-slate-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-teal-600 transition-all"
                        style={{ width: `${packageUploadProgress}%` }}
                      />
                    </div>
                    <p className="text-xs font-mono text-teal-700 dark:text-teal-400">
                      Uploading package... {packageUploadProgress}%
                    </p>
                  </div>
                )}

                <input
                  required
                  type="url"
                  value={softwareForm.downloadUrl}
                  onChange={(e) => setSoftwareForm({ ...softwareForm, downloadUrl: e.target.value })}
                  placeholder="Firebase Storage URL auto-fills here (or paste Store Link)"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-mono"
                />
              </div>

              {/* Direct Thumbnail Image Upload to Firebase Storage */}
              <div className="space-y-2 rounded-xl border border-slate-200 dark:border-zinc-800 p-4 bg-slate-50/70 dark:bg-zinc-950/60">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-teal-600" />
                    Upload Preview Image from PC
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold cursor-pointer hover:opacity-90">
                    <Upload className="w-3.5 h-3.5" />
                    Choose Image
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleThumbnailUpload(file);
                      }}
                    />
                  </label>
                </div>

                {imageUploadProgress !== null && (
                  <div className="space-y-1">
                    <div className="h-1.5 w-full bg-slate-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-teal-600 transition-all"
                        style={{ width: `${imageUploadProgress}%` }}
                      />
                    </div>
                    <p className="text-xs font-mono text-teal-700 dark:text-teal-400">
                      Uploading image... {imageUploadProgress}%
                    </p>
                  </div>
                )}

                <div className="flex items-center gap-3">
                  {softwareForm.thumbnailUrl && (
                    <img
                      src={softwareForm.thumbnailUrl}
                      alt="Preview"
                      referrerPolicy="no-referrer"
                      className="w-16 h-12 rounded-lg object-cover border border-slate-200 dark:border-zinc-800 shrink-0"
                    />
                  )}
                  <input
                    value={softwareForm.thumbnailUrl}
                    onChange={(e) => setSoftwareForm({ ...softwareForm, thumbnailUrl: e.target.value })}
                    placeholder="Image URL auto-fills after upload"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-mono"
                  />
                </div>
              </div>

              {/* Multiple App Screenshots Upload */}
              <div className="space-y-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 p-4 bg-slate-50/70 dark:bg-zinc-950/60">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-teal-600" />
                    App Screenshots ({softwareForm.screenshots.length}/10)
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold cursor-pointer hover:opacity-90">
                    <Upload className="w-3.5 h-3.5" />
                    {screenshotsUploading ? 'Uploading...' : 'Add Screenshots'}
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={screenshotsUploading || softwareForm.screenshots.length >= 10}
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files && e.target.files.length > 0) {
                          handleScreenshotsUpload(e.target.files);
                        }
                      }}
                    />
                  </label>
                </div>

                {softwareForm.screenshots.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 pt-1">
                    {softwareForm.screenshots.map((url, idx) => (
                      <div key={`${url}-${idx}`} className="relative group aspect-video rounded-lg overflow-hidden border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
                        <img
                          src={url}
                          alt={`Screenshot ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setSoftwareForm((prev) => ({
                              ...prev,
                              screenshots: prev.screenshots.filter((_, i) => i !== idx),
                            }))
                          }
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                          aria-label="Remove screenshot"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3 rounded-xl border border-slate-200 dark:border-zinc-800 p-4 bg-slate-50/70 dark:bg-zinc-950/60">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                      Custom Installation Guide ({guideStepsDraft.length}/{MAX_INSTALL_GUIDE_STEPS}, optional)
                    </label>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      Press Enter freely inside any step. Optionally attach a screenshot or YouTube tutorial per step.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={guideStepsDraft.length >= MAX_INSTALL_GUIDE_STEPS}
                    onClick={() =>
                      setGuideStepsDraft((prev) => [
                        ...prev,
                        {
                          id: createInstallGuideStepId(prev.length),
                          text: '',
                          mediaType: 'none',
                        },
                      ])
                    }
                    className="h-8 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Step</span>
                  </button>
                </div>

                {stepImageError && (
                  <p className="text-[11px] text-red-600 dark:text-red-400 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    {stepImageError}
                  </p>
                )}

                {guideStepsDraft.length === 0 ? (
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 italic py-1">
                    No custom steps added — the Installation Guide section will stay hidden on the software page.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {guideStepsDraft.map((step, idx) => {
                      const activeMedia: InstallGuideStepMediaType =
                        step.mediaType === 'image' || step.mediaType === 'video'
                          ? step.mediaType
                          : 'none';
                      const detectedStepVideoId =
                        activeMedia === 'video'
                          ? extractYouTubeVideoId(step.videoEmbed || '')
                          : null;
                      const isUploadingThisStep = stepImageUploadingId === step.id;
                      const hasSafeStepImage =
                        activeMedia === 'image' && isSafeInstallGuideImageUrl(step.imageUrl);

                      return (
                        <div
                          key={step.id}
                          className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-zinc-200">
                              <span className="font-mono text-xs font-semibold w-6 h-6 rounded-md bg-teal-100 dark:bg-teal-950/60 text-teal-900 dark:text-teal-300 flex items-center justify-center tabular-nums">
                                {idx + 1}
                              </span>
                              <span>Step {idx + 1}</span>
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                title="Move Up"
                                onClick={() =>
                                  setGuideStepsDraft((prev) => {
                                    if (idx === 0) return prev;
                                    const next = [...prev];
                                    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                    return next;
                                  })
                                }
                                className="p-1 rounded-md border border-slate-200 dark:border-zinc-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-35 cursor-pointer"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === guideStepsDraft.length - 1}
                                title="Move Down"
                                onClick={() =>
                                  setGuideStepsDraft((prev) => {
                                    if (idx >= prev.length - 1) return prev;
                                    const next = [...prev];
                                    [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                                    return next;
                                  })
                                }
                                className="p-1 rounded-md border border-slate-200 dark:border-zinc-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-35 cursor-pointer"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Delete Step"
                                onClick={() =>
                                  setGuideStepsDraft((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="p-1 rounded-md border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <textarea
                            rows={2}
                            maxLength={2000}
                            value={step.text}
                            onChange={(e) => {
                              const val = e.target.value;
                              setGuideStepsDraft((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, text: val } : item))
                              );
                            }}
                            placeholder={`Write instructions / caption for Step ${idx + 1} (Enter creates a new line inside this step)...`}
                            className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm leading-relaxed"
                          />

                          {/* Optional Step Media Selector */}
                          <div className="pt-1 border-t border-slate-100 dark:border-zinc-800/80 space-y-2.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 mr-1">
                                Media (optional):
                              </span>
                              {(
                                [
                                  { id: 'none', label: 'None' },
                                  { id: 'image', label: 'Image' },
                                  { id: 'video', label: 'YouTube Video' },
                                ] as const
                              ).map((opt) => {
                                const selected = activeMedia === opt.id;
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() =>
                                      setGuideStepsDraft((prev) =>
                                        prev.map((item, i) =>
                                          i === idx ? { ...item, mediaType: opt.id } : item
                                        )
                                      )
                                    }
                                    className={`h-7 px-2.5 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 border transition-colors cursor-pointer ${
                                      selected
                                        ? 'bg-teal-700 text-white border-teal-700 dark:bg-teal-500 dark:text-slate-950 dark:border-teal-500'
                                        : 'bg-slate-50 dark:bg-zinc-950 text-slate-600 dark:text-zinc-300 border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800'
                                    }`}
                                  >
                                    {opt.id === 'image' && <ImageIcon className="w-3 h-3" />}
                                    {opt.id === 'video' && <Video className="w-3 h-3" />}
                                    <span>{opt.label}</span>
                                  </button>
                                );
                              })}
                            </div>

                            {activeMedia === 'image' && (
                              <div className="space-y-2 rounded-lg bg-slate-50 dark:bg-zinc-950 p-2.5 border border-slate-200/80 dark:border-zinc-800">
                                <div className="flex flex-wrap items-center gap-2">
                                  <label
                                    className={`h-8 px-3 rounded-lg border border-dashed border-teal-600/60 dark:border-teal-500/50 bg-teal-50/70 dark:bg-teal-950/30 text-teal-800 dark:text-teal-300 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-teal-100/70 dark:hover:bg-teal-950/50 ${
                                      isUploadingThisStep ? 'opacity-60 pointer-events-none' : ''
                                    }`}
                                  >
                                    <Upload className="w-3.5 h-3.5" />
                                    <span>
                                      {isUploadingThisStep ? 'Uploading...' : 'Upload Image'}
                                    </span>
                                    <input
                                      type="file"
                                      accept="image/*"
                                      className="hidden"
                                      disabled={isUploadingThisStep}
                                      onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) void handleInstallStepImageUpload(step.id, file);
                                        e.target.value = '';
                                      }}
                                    />
                                  </label>

                                  <input
                                    type="text"
                                    inputMode="url"
                                    value={step.imageUrl || ''}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setGuideStepsDraft((prev) =>
                                        prev.map((item, i) =>
                                          i === idx ? { ...item, imageUrl: val } : item
                                        )
                                      );
                                    }}
                                    placeholder="Or paste direct image URL (https://...)"
                                    className="flex-1 min-w-[200px] h-8 px-2.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs"
                                  />
                                </div>

                                {step.imageUrl?.trim() && !hasSafeStepImage && (
                                  <p className="text-[11px] text-amber-700 dark:text-amber-400 flex items-center gap-1">
                                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                    Enter a valid http:// or https:// image URL.
                                  </p>
                                )}

                                {hasSafeStepImage && (
                                  <div className="relative inline-block rounded-lg overflow-hidden border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
                                    <img
                                      src={step.imageUrl}
                                      alt={`Step ${idx + 1} preview`}
                                      referrerPolicy="no-referrer"
                                      className="max-h-36 w-auto object-contain block"
                                    />
                                    <button
                                      type="button"
                                      title="Remove Image"
                                      onClick={() =>
                                        setGuideStepsDraft((prev) =>
                                          prev.map((item, i) =>
                                            i === idx ? { ...item, imageUrl: '' } : item
                                          )
                                        )
                                      }
                                      className="absolute top-1.5 right-1.5 w-6 h-6 rounded-md bg-slate-900/80 hover:bg-red-600 text-white flex items-center justify-center cursor-pointer"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}

                            {activeMedia === 'video' && (
                              <div className="space-y-2 rounded-lg bg-slate-50 dark:bg-zinc-950 p-2.5 border border-slate-200/80 dark:border-zinc-800">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                                    Paste YouTube &lt;iframe&gt; embed code or any YouTube link
                                  </span>
                                  {(step.videoEmbed || '').trim().length > 0 && (
                                    <span
                                      className={`text-[11px] font-mono inline-flex items-center gap-1 ${
                                        detectedStepVideoId
                                          ? 'text-emerald-700 dark:text-emerald-400'
                                          : 'text-amber-700 dark:text-amber-400'
                                      }`}
                                    >
                                      {detectedStepVideoId ? (
                                        <>
                                          <CheckCircle2 className="w-3.5 h-3.5" />
                                          ID: {detectedStepVideoId}
                                        </>
                                      ) : (
                                        <>
                                          <AlertCircle className="w-3.5 h-3.5" />
                                          Invalid YouTube embed/URL
                                        </>
                                      )}
                                    </span>
                                  )}
                                </div>
                                <textarea
                                  rows={2}
                                  maxLength={1500}
                                  value={step.videoEmbed || ''}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setGuideStepsDraft((prev) =>
                                      prev.map((item, i) =>
                                        i === idx ? { ...item, videoEmbed: val } : item
                                      )
                                    );
                                  }}
                                  placeholder='<iframe src="https://www.youtube.com/embed/..." ...></iframe> or https://youtu.be/...'
                                  className="w-full p-2 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-mono leading-relaxed"
                                />
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    <p className="text-right text-[10px] font-mono text-slate-400">
                      Text backup: {serializeInstallGuideSteps(guideStepsDraft.map((s) => s.text)).length} / 4000 chars
                    </p>
                  </div>
                )}
              </div>

              {/* Step-by-Step Software Guide Videos (YouTube Embeds) */}
              <div className="space-y-3 rounded-xl border border-slate-200 dark:border-zinc-800 p-4 bg-slate-50/70 dark:bg-zinc-950/60">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                      <Video className="w-4 h-4 text-teal-600" />
                      Software Guide Videos ({softwareForm.guideVideos.length}/25)
                    </label>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                      Add numbered YouTube tutorial videos. Paste full YouTube &lt;iframe&gt; embed code or any YouTube link.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={softwareForm.guideVideos.length >= 25}
                    onClick={() =>
                      setSoftwareForm((prev) => ({
                        ...prev,
                        guideVideos: [
                          ...prev.guideVideos,
                          {
                            id: `vid_${Date.now()}_${prev.guideVideos.length + 1}`,
                            title: '',
                            embedInput: '',
                            description: '',
                          },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-40 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Video
                  </button>
                </div>

                {softwareForm.guideVideos.length === 0 ? (
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    No guide videos added yet. Click &quot;Add Video&quot; to attach step-by-step tutorials below the Installation Guide.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {softwareForm.guideVideos.map((vid, idx) => {
                      const detectedId = extractYouTubeVideoId(vid.embedInput);
                      return (
                        <div
                          key={vid.id}
                          className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-teal-500/15 text-teal-800 dark:bg-teal-500/20 dark:text-teal-300">
                                Video #{idx + 1}
                              </span>
                              {vid.embedInput.trim().length > 0 && (
                                <span
                                  className={`text-[11px] font-mono inline-flex items-center gap-1 ${
                                    detectedId
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : 'text-amber-700 dark:text-amber-400'
                                  }`}
                                >
                                  {detectedId ? (
                                    <>
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      ID: {detectedId}
                                    </>
                                  ) : (
                                    <>
                                      <AlertCircle className="w-3.5 h-3.5" />
                                      Invalid YouTube embed/URL
                                    </>
                                  )}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => {
                                  if (idx === 0) return;
                                  const next = [...softwareForm.guideVideos];
                                  [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                  setSoftwareForm({ ...softwareForm, guideVideos: next });
                                }}
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
                                title="Move Up"
                                aria-label="Move video up"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === softwareForm.guideVideos.length - 1}
                                onClick={() => {
                                  if (idx === softwareForm.guideVideos.length - 1) return;
                                  const next = [...softwareForm.guideVideos];
                                  [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                                  setSoftwareForm({ ...softwareForm, guideVideos: next });
                                }}
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
                                title="Move Down"
                                aria-label="Move video down"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setSoftwareForm({
                                    ...softwareForm,
                                    guideVideos: softwareForm.guideVideos.filter((_, i) => i !== idx),
                                  })
                                }
                                className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                                title="Remove Video"
                                aria-label="Remove video"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={vid.title}
                              onChange={(e) => {
                                const next = [...softwareForm.guideVideos];
                                next[idx] = { ...vid, title: e.target.value };
                                setSoftwareForm({ ...softwareForm, guideVideos: next });
                              }}
                              placeholder={`Video ${idx + 1} Topic / Title (e.g. How to Install)`}
                              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-xs"
                            />
                            <input
                              type="text"
                              value={vid.description || ''}
                              onChange={(e) => {
                                const next = [...softwareForm.guideVideos];
                                next[idx] = { ...vid, description: e.target.value };
                                setSoftwareForm({ ...softwareForm, guideVideos: next });
                              }}
                              placeholder="Short topic note (optional)"
                              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-xs"
                            />
                          </div>

                          <textarea
                            rows={2}
                            value={vid.embedInput}
                            onChange={(e) => {
                              const next = [...softwareForm.guideVideos];
                              next[idx] = { ...vid, embedInput: e.target.value };
                              setSoftwareForm({ ...softwareForm, guideVideos: next });
                            }}
                            placeholder='Paste YouTube <iframe> embed code or URL (e.g. https://youtu.be/...)'
                            className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-xs font-mono"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Multi-Platform Linked Versions & Shared License */}
              <div className="space-y-3 rounded-xl border border-slate-200 dark:border-zinc-800 p-4 bg-slate-50/70 dark:bg-zinc-950/60">
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                    <Link2 className="w-4 h-4 text-teal-600" />
                    Other Platform Versions ({softwareForm.linkedSoftwareIds.length}/10)
                  </label>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                    Link Windows, Android, Chrome, or macOS editions of this same app so visitors can switch directly from the page.
                  </p>
                </div>

                {softwareList.filter((s) => s.id !== editingId && s.id !== cleanSlugPreview).length === 0 ? (
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Publish another software package first (e.g., PC or Android version), then tick it here to link them together.
                  </p>
                ) : (
                  <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-1">
                    {softwareList
                      .filter((s) => s.id !== editingId && s.id !== cleanSlugPreview)
                      .map((cand) => {
                        const isChecked = softwareForm.linkedSoftwareIds.includes(cand.id);
                        return (
                          <label
                            key={cand.id}
                            className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                              isChecked
                                ? 'border-teal-600/50 bg-teal-500/10 text-teal-950 dark:text-teal-100'
                                : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setSoftwareForm((prev) => ({
                                  ...prev,
                                  linkedSoftwareIds: checked
                                    ? Array.from(new Set([...prev.linkedSoftwareIds, cand.id])).slice(0, 10)
                                    : prev.linkedSoftwareIds.filter((id) => id !== cand.id),
                                }));
                              }}
                              className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                            />
                            <PlatformIcon platform={cand.platform} className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                            <span className="truncate font-medium flex-1">{cand.name}</span>
                            <span className="font-mono text-[10px] opacity-70 shrink-0">
                              {cand.platform}
                            </span>
                          </label>
                        );
                      })}
                  </div>
                )}

                <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-zinc-800">
                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={softwareForm.syncLinksTwoWay}
                      onChange={(e) =>
                        setSoftwareForm({ ...softwareForm, syncLinksTwoWay: e.target.checked })
                      }
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    <span>Auto-sync links across selected versions</span>
                  </label>

                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={softwareForm.shareLicenseAcrossLinked}
                      onChange={(e) =>
                        setSoftwareForm({
                          ...softwareForm,
                          shareLicenseAcrossLinked: e.target.checked,
                          licenseGroupId:
                            e.target.checked && !softwareForm.licenseGroupId
                              ? cleanSlugPreview || 'shared-app'
                              : softwareForm.licenseGroupId,
                        })
                      }
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    <span>Share 1 License Key across linked versions (no double payment)</span>
                  </label>

                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={softwareForm.syncPricingAcrossLinked}
                      onChange={(e) =>
                        setSoftwareForm({
                          ...softwareForm,
                          syncPricingAcrossLinked: e.target.checked,
                        })
                      }
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    <span>Auto-sync pricing &amp; custom plans to linked versions</span>
                  </label>

                  {softwareForm.shareLicenseAcrossLinked && (
                    <div className="pl-6">
                      <input
                        type="text"
                        value={softwareForm.licenseGroupId}
                        onChange={(e) =>
                          setSoftwareForm({
                            ...softwareForm,
                            licenseGroupId: e.target.value.replace(/[^a-zA-Z0-9_-]/g, '-').toLowerCase(),
                          })
                        }
                        placeholder={`Shared License Group ID (default: ${cleanSlugPreview || 'slug'})`}
                        className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-mono"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Live Rank Math-Style SEO Score & Google Search Preview */}
              <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-950/70 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                    SEO Health &amp; Google Snippet Preview
                  </span>
                  <span
                    className={`font-mono text-xs font-bold px-2.5 py-0.5 rounded-md ${
                      seoAudit.score >= 80
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                        : seoAudit.score >= 50
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                        : 'bg-red-500/15 text-red-700 dark:text-red-400'
                    }`}
                  >
                    {seoAudit.score} / 100
                  </span>
                </div>

                <div className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3 space-y-1">
                  <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 truncate">
                    toolpotro › software › {cleanSlugPreview || 'slug'}
                  </p>
                  <p className="text-sm font-semibold text-blue-700 dark:text-sky-400 truncate">
                    {seoAudit.titlePreview}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-zinc-400 line-clamp-2">
                    {softwareForm.tagline.trim() || 'Add a concise tagline describing key features and target OS.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {seoAudit.checks.map((chk) => (
                    <div
                      key={chk.label}
                      className="flex items-start gap-1.5 text-[11px] text-slate-600 dark:text-zinc-400"
                    >
                      {chk.ok ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      )}
                      <span>{chk.label}</span>
                    </div>
                  ))}
                </div>
              </div>

              {uploadError && (
                <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{uploadError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={closeSoftwareModal}
                  className="h-10 px-4 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold"
                >
                  {t.admin.cancel}
                </button>
                <button
                  type="submit"
                  disabled={savingSoftware || packageUploadProgress !== null || imageUploadProgress !== null}
                  className="h-10 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {savingSoftware ? 'Saving...' : t.admin.saveSoftware}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Coupon Creation Modal */}
      {showCouponModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-zinc-50">
                {t.admin.addCoupon}
              </h2>
              <button
                type="button"
                onClick={() => setShowCouponModal(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCoupon} className="space-y-4">
              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-zinc-400">
                  Coupon Code
                </label>
                <input
                  required
                  value={couponForm.code}
                  onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })}
                  placeholder="LAUNCH25"
                  className="mt-1 w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm font-mono uppercase"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-zinc-400">
                    Discount Type
                  </label>
                  <select
                    value={couponForm.discountType}
                    onChange={(e) =>
                      setCouponForm({ ...couponForm, discountType: e.target.value as DiscountType })
                    }
                    className="mt-1 w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm"
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="flat">Flat ($)</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-zinc-400">
                    Value
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    max={couponForm.discountType === 'percentage' ? 100 : 10000}
                    value={couponForm.discountValue}
                    onChange={(e) =>
                      setCouponForm({ ...couponForm, discountValue: Number(e.target.value) })
                    }
                    className="mt-1 w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-zinc-400">
                    Expiry Date
                  </label>
                  <input
                    type="date"
                    required
                    value={couponForm.expiryDate}
                    onChange={(e) => setCouponForm({ ...couponForm, expiryDate: e.target.value })}
                    className="mt-1 w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-zinc-400">
                    Usage Limit
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={couponForm.usageLimit}
                    onChange={(e) =>
                      setCouponForm({ ...couponForm, usageLimit: Number(e.target.value) })
                    }
                    className="mt-1 w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-zinc-400">
                  Scope Control
                </label>
                <select
                  value={couponForm.scope}
                  onChange={(e) =>
                    setCouponForm({ ...couponForm, scope: e.target.value as CouponScope })
                  }
                  className="mt-1 w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-sm"
                >
                  <option value="all">{t.admin.scopeAll}</option>
                  <option value="specific">{t.admin.scopeSpecific}</option>
                </select>
              </div>

              {couponForm.scope === 'specific' && (
                <div className="space-y-2 max-h-40 overflow-y-auto rounded-xl border border-slate-200 dark:border-zinc-800 p-3 bg-slate-50 dark:bg-zinc-950">
                  {softwareList.map((s) => {
                    const checked = couponForm.targetSoftwareIds.includes(s.id);
                    return (
                      <label key={s.id} className="flex items-center gap-2.5 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...couponForm.targetSoftwareIds, s.id]
                              : couponForm.targetSoftwareIds.filter((id) => id !== s.id);
                            setCouponForm({ ...couponForm, targetSoftwareIds: next });
                          }}
                        />
                        <span>{s.name}</span>
                      </label>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCouponModal(false)}
                  className="h-10 px-4 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold"
                >
                  {t.admin.cancel}
                </button>
                <button
                  type="submit"
                  disabled={savingCoupon}
                  className="h-10 px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold disabled:opacity-60"
                >
                  {t.admin.createCoupon}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Permanent Delete Order Confirmation Modal */}
      {pendingDeleteOrder && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !deletingOrder && setPendingDeleteOrder(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-500/15 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-50">
                  Delete Order &amp; License Permanently?
                </h3>
                <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                  This will permanently erase the order record and license key from Firestore. It cannot be undone. (If you only want to block access while keeping records, use <strong>Revoke</strong> instead.)
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 p-3.5 space-y-1 text-xs">
              <p className="font-semibold text-slate-900 dark:text-zinc-100">
                {pendingDeleteOrder.customerName} ({pendingDeleteOrder.customerEmail})
              </p>
              <p className="text-slate-600 dark:text-zinc-400">
                {pendingDeleteOrder.softwareName} · {pendingDeleteOrder.planName || 'Standard'}
              </p>
              {pendingDeleteOrder.licenseKey && (
                <p className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                  Key: {pendingDeleteOrder.licenseKey}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={deletingOrder}
                onClick={() => setPendingDeleteOrder(null)}
                className="h-10 px-4 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
              >
                {t.admin.cancel}
              </button>
              <button
                type="button"
                disabled={deletingOrder}
                onClick={() => void handleDeleteOrderAndLicense(pendingDeleteOrder)}
                className="h-10 px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deletingOrder ? 'Deleting...' : 'OK, Delete Permanently'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
