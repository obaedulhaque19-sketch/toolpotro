import type { Timestamp } from 'firebase/firestore';

export type Language = 'en' | 'bn' | 'hi';

export type SoftwareCategory = 'desktop' | 'android' | 'extension' | 'utility';
export type SoftwarePlatform = 'Windows' | 'Android' | 'Chrome' | 'macOS' | 'Cross-Platform';
export type SoftwareFileType = '.exe' | '.zip' | '.apk' | 'Store Link';
export type SoftwareStatus = 'active' | 'archived';
export type SoftwarePricingMode = 'free' | 'paid_download' | 'freemium_license';
export type CurrencyCode = 'USD' | 'BDT';

export type PlanHighlightTag =
  | ''
  | 'best_selling'
  | 'most_popular'
  | 'best_value'
  | 'recommended'
  | 'hot_deal';

export interface SubscriptionPlan {
  id: string;
  name: string;
  durationDays: number;
  price: number;
  compareAtPrice?: number;
  badge?: string;
  highlightTag?: PlanHighlightTag;
  description?: string;
}

export interface SoftwareGuideVideo {
  id: string;
  title: string;
  embedInput: string;
  description?: string;
}

export type InstallGuideStepMediaType = 'none' | 'image' | 'video';

export interface InstallGuideStepItem {
  id: string;
  text: string;
  mediaType?: InstallGuideStepMediaType;
  imageUrl?: string;
  videoEmbed?: string;
}

export interface SoftwareItem {
  id: string;
  name: string;
  slug: string;
  tagline: string;
  description: string;
  category: SoftwareCategory;
  platform: SoftwarePlatform;
  fileType: SoftwareFileType;
  version: string;
  fileSize: string;
  downloadUrl: string;
  thumbnailUrl?: string;
  screenshots?: string[];
  installGuide?: string;
  installGuideSteps?: InstallGuideStepItem[];
  guideVideos?: SoftwareGuideVideo[];
  linkedSoftwareIds?: string[];
  licenseGroupId?: string;
  price: number;
  pricingMode?: SoftwarePricingMode;
  currency?: CurrencyCode;
  plans?: SubscriptionPlan[];
  generateLicenseKey?: boolean;
  gracePeriodHours?: number;
  maxDevices?: number;
  maxTransfersPerMonth?: number;
  downloadsCount: number;
  status: SoftwareStatus;
  featured: boolean;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export type DiscountType = 'percentage' | 'flat';
export type CouponScope = 'all' | 'specific';

export interface CouponCode {
  id: string;
  code: string;
  discountType: DiscountType;
  discountValue: number;
  scope: CouponScope;
  targetSoftwareIds: string[];
  expiryDate: string;
  usageLimit: number;
  usedCount: number;
  active: boolean;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface DownloadEvent {
  id: string;
  softwareId: string;
  softwareName: string;
  platform: string;
  couponCode?: string;
  finalPrice: number;
  createdAt?: Timestamp | Date | string;
}

export type PaymentMethod = 'bkash' | 'nagad' | 'free';
export type LicenseStatus = 'provisional' | 'verified' | 'payment_required' | 'revoked';

export interface PaymentOrder {
  id: string;
  orderId: string;
  softwareId: string;
  softwareName: string;
  planId?: string;
  planName?: string;
  durationDays?: number;
  currency: CurrencyCode;
  amount: number;
  originalAmount?: number;
  discountAmount?: number;
  couponCode?: string;
  pricingSource?: 'server' | 'legacy';
  paymentMethod: PaymentMethod;
  customerName: string;
  customerEmail: string;
  senderPhone: string;
  trxId: string;
  licenseKey?: string;
  orderType?: 'new' | 'renewal';
  renewalApplied?: boolean;
  previousExpiresAtMs?: number;
  status: LicenseStatus;
  graceUntilMs: number;
  expiresAtMs: number;
  notes?: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface LicenseRecord {
  id: string;
  licenseKey: string;
  orderId: string;
  softwareId: string;
  softwareName: string;
  planId?: string;
  planName?: string;
  durationDays?: number;
  currency: CurrencyCode;
  amount: number;
  originalAmount?: number;
  discountAmount?: number;
  couponCode?: string;
  pricingSource?: 'server' | 'legacy';
  paymentMethod?: PaymentMethod;
  senderPhone?: string;
  trxId: string;
  status: LicenseStatus;
  graceUntilMs: number;
  expiresAtMs: number;
  maxDevices: number;
  boundDevices: string[];
  maxTransfersPerMonth?: number;
  transferCount?: number;
  transferWindowStartMs?: number;
  lastTransferredAtMs?: number;
  resubmittedTrxId?: string;
  resubmittedPhone?: string;
  resubmittedPaymentMethod?: PaymentMethod;
  resubmittedAtMs?: number;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface SmsTransaction {
  id: string;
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
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface PaymentDisplaySettings {
  bkashNumber: string;
  nagadNumber: string;
  bkashEnabled: boolean;
  nagadEnabled: boolean;
  paymentNote: string;
  defaultGraceHours: number;
}

export type StaffRole = 'owner' | 'moderator';

export interface ModeratorRecord {
  uid: string;
  email: string;
  displayName?: string;
  role: 'moderator';
  active: boolean;
  createdBy?: string;
  createdAt?: Timestamp | Date | string;
  updatedAt?: Timestamp | Date | string;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  targetType: 'software' | 'order' | 'license' | 'coupon' | 'sms' | 'review';
  targetId: string;
  targetLabel: string;
  actorUid: string;
  actorEmail: string;
  actorRole: StaffRole;
  beforeJson?: string;
  afterJson?: string;
  note?: string;
  reviewed: boolean;
  reviewedBy?: string;
  reviewedAtMs?: number;
  restoredAtMs?: number;
  createdAt?: Timestamp | Date | string;
}

export type ReviewSourceType = 'paid_license' | 'free_passkey';
export type ReviewStatus = 'published' | 'hidden';

export interface SoftwareReviewPublic {
  id: string;
  softwareId: string;
  reviewerName: string;
  maskedEmail: string;
  rating: number;
  comment: string;
  avatarSeed: string;
  sourceType: ReviewSourceType;
  verified: boolean;
  adminReply?: string;
}

export interface SoftwareReviewAdmin extends SoftwareReviewPublic {
  softwareName: string;
  reviewerEmail: string;
  passkeyRef: string;
  status: ReviewStatus;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ReviewsSummaryResponse {
  ok: boolean;
  softwareId: string;
  ratingAvg: number;
  ratingCount: number;
  distribution: Record<string, number>;
  reviews: SoftwareReviewPublic[];
  total: number;
  page: number;
  hasMore: boolean;
}

