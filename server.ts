import express from 'express';
import rateLimit from 'express-rate-limit';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebasePublicConfig {
  apiKey: string;
  projectId: string;
  databaseId: string;
}

function getFirebasePublicConfig(): FirebasePublicConfig {
  let fileCfg: { apiKey?: string; projectId?: string; firestoreDatabaseId?: string } = {};
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      fileCfg = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    }
  } catch {
    // Ignore fallback read errors
  }
  return {
    apiKey: process.env.VITE_FIREBASE_API_KEY || fileCfg.apiKey || '',
    projectId: process.env.VITE_FIREBASE_PROJECT_ID || fileCfg.projectId || '',
    databaseId:
      process.env.VITE_FIREBASE_DATABASE_ID || fileCfg.firestoreDatabaseId || '(default)',
  };
}

function getFirebaseApiKey(): string {
  return getFirebasePublicConfig().apiKey;
}

interface PublicSoftwareMeta {
  id: string;
  name: string;
  version: string;
  platform: string;
  category: string;
  fileType: string;
  fileSize: string;
  tagline: string;
  description: string;
  thumbnailUrl: string;
  licenseGroupId: string;
  linkedSoftwareIds: string[];
  price: number;
  maxTransfersPerMonth?: number;
  downloadsCount: number;
}

const softwareMetaCache = new Map<string, { expiresAt: number; data: PublicSoftwareMeta | null }>();

async function fetchPublicSoftwareMeta(softwareId: string): Promise<PublicSoftwareMeta | null> {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(softwareId)) {
    return null;
  }

  const now = Date.now();
  const cached = softwareMetaCache.get(softwareId);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  const cfg = getFirebasePublicConfig();
  if (!cfg.apiKey || !cfg.projectId) {
    return null;
  }

  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      cfg.projectId
    )}/databases/${encodeURIComponent(cfg.databaseId)}/documents/software/${encodeURIComponent(
      softwareId
    )}?key=${encodeURIComponent(cfg.apiKey)}`;

    const resp = await fetch(endpoint, { signal: AbortSignal.timeout(2500) });
    if (!resp.ok) {
      softwareMetaCache.set(softwareId, { expiresAt: now + 30_000, data: null });
      return null;
    }

    const docJson = (await resp.json()) as {
      fields?: Record<
        string,
        {
          stringValue?: string;
          integerValue?: string;
          doubleValue?: number;
          arrayValue?: { values?: Array<{ stringValue?: string }> };
        }
      >;
    };
    const fields = docJson.fields;
    if (!fields || fields.status?.stringValue !== 'active') {
      softwareMetaCache.set(softwareId, { expiresAt: now + 30_000, data: null });
      return null;
    }

    const linkedSoftwareIds = Array.isArray(fields.linkedSoftwareIds?.arrayValue?.values)
      ? fields.linkedSoftwareIds.arrayValue.values
          .map((v) => String(v?.stringValue || '').trim())
          .filter((id) => /^[a-zA-Z0-9_-]{1,128}$/.test(id))
      : [];

    const item: PublicSoftwareMeta = {
      id: softwareId,
      name: fields.name?.stringValue || 'Toolpotro Software',
      version: fields.version?.stringValue || 'v1.0',
      platform: fields.platform?.stringValue || 'Cross-Platform',
      category: fields.category?.stringValue || 'utility',
      fileType: fields.fileType?.stringValue || '',
      fileSize: fields.fileSize?.stringValue || '',
      tagline: fields.tagline?.stringValue || '',
      description: fields.description?.stringValue || '',
      thumbnailUrl: fields.thumbnailUrl?.stringValue || '',
      licenseGroupId: fields.licenseGroupId?.stringValue?.trim() || '',
      linkedSoftwareIds,
      price: Number(fields.price?.doubleValue ?? fields.price?.integerValue ?? 0),
      maxTransfersPerMonth:
        fields.maxTransfersPerMonth !== undefined
          ? Math.max(
              0,
              Math.min(
                100,
                Math.floor(
                  Number(
                    fields.maxTransfersPerMonth.integerValue ??
                      fields.maxTransfersPerMonth.doubleValue ??
                      3
                  )
                )
              )
            )
          : undefined,
      downloadsCount: Number(
        fields.downloadsCount?.integerValue ?? fields.downloadsCount?.doubleValue ?? 0
      ),
    };

    if (softwareMetaCache.size > 100) {
      const oldestKey = softwareMetaCache.keys().next().value;
      if (oldestKey) softwareMetaCache.delete(oldestKey);
    }
    softwareMetaCache.set(softwareId, { expiresAt: now + 60_000, data: item });
    return item;
  } catch {
    return null;
  }
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeXml(value: string): string {
  return escapeHtmlAttr(value);
}

interface ActiveSeoListItem {
  id: string;
  name: string;
  version: string;
  platform: string;
  fileType: string;
  tagline: string;
  updatedAtIso: string;
}

let activeSoftwareCache: { expiresAt: number; items: ActiveSeoListItem[] } | null = null;
let contactSettingsCache: {
  expiresAt: number;
  data: { contactEmail: string; facebookUrl: string };
} | null = null;
let redirectsCache: { expiresAt: number; map: Record<string, string> } | null = null;

async function fetchAllActiveSoftwareForSeo(): Promise<ActiveSeoListItem[]> {
  const now = Date.now();
  if (activeSoftwareCache && activeSoftwareCache.expiresAt > now) {
    return activeSoftwareCache.items;
  }

  const cfg = getFirebasePublicConfig();
  if (!cfg.apiKey || !cfg.projectId) {
    return [];
  }

  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      cfg.projectId
    )}/databases/${encodeURIComponent(cfg.databaseId)}/documents:runQuery?key=${encodeURIComponent(
      cfg.apiKey
    )}`;

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'software' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'status' },
              op: 'EQUAL',
              value: { stringValue: 'active' },
            },
          },
          limit: 500,
        },
      }),
      signal: AbortSignal.timeout(3500),
    });

    if (!resp.ok) {
      return activeSoftwareCache?.items || [];
    }

    const rows = (await resp.json()) as Array<{
      document?: {
        name?: string;
        updateTime?: string;
        fields?: Record<string, { stringValue?: string }>;
      };
    }>;

    const list: ActiveSeoListItem[] = [];
    for (const row of rows) {
      const doc = row.document;
      if (!doc?.name || !doc.fields) continue;
      const id = doc.name.split('/').pop() || '';
      if (!id) continue;
      list.push({
        id,
        name: doc.fields.name?.stringValue || id,
        version: doc.fields.version?.stringValue || 'v1.0',
        platform: doc.fields.platform?.stringValue || 'Cross-Platform',
        fileType: doc.fields.fileType?.stringValue || '',
        tagline: doc.fields.tagline?.stringValue || '',
        updatedAtIso: doc.updateTime || new Date().toISOString(),
      });
    }

    activeSoftwareCache = { expiresAt: now + 60_000, items: list };
    return list;
  } catch {
    return activeSoftwareCache?.items || [];
  }
}

async function fetchContactSettings(): Promise<{ contactEmail: string; facebookUrl: string }> {
  const defaults = {
    contactEmail: 'obaedulhaque19@gmail.com',
    facebookUrl: 'https://www.facebook.com/toolpotro',
  };
  const now = Date.now();
  if (contactSettingsCache && contactSettingsCache.expiresAt > now) {
    return contactSettingsCache.data;
  }

  const cfg = getFirebasePublicConfig();
  if (!cfg.apiKey || !cfg.projectId) return defaults;

  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      cfg.projectId
    )}/databases/${encodeURIComponent(
      cfg.databaseId
    )}/documents/settings/contact?key=${encodeURIComponent(cfg.apiKey)}`;
    const resp = await fetch(endpoint, { signal: AbortSignal.timeout(2000) });
    if (!resp.ok) {
      contactSettingsCache = { expiresAt: now + 60_000, data: defaults };
      return defaults;
    }
    const json = (await resp.json()) as {
      fields?: {
        contactEmail?: { stringValue?: string };
        facebookUrl?: { stringValue?: string };
      };
    };
    const data = {
      contactEmail: json.fields?.contactEmail?.stringValue?.trim() || defaults.contactEmail,
      facebookUrl: json.fields?.facebookUrl?.stringValue?.trim() || defaults.facebookUrl,
    };
    contactSettingsCache = { expiresAt: now + 60_000, data };
    return data;
  } catch {
    return defaults;
  }
}

async function fetchSlugRedirects(): Promise<Record<string, string>> {
  const now = Date.now();
  if (redirectsCache && redirectsCache.expiresAt > now) {
    return redirectsCache.map;
  }

  const cfg = getFirebasePublicConfig();
  if (!cfg.apiKey || !cfg.projectId) return {};

  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      cfg.projectId
    )}/databases/${encodeURIComponent(
      cfg.databaseId
    )}/documents/settings/redirects?key=${encodeURIComponent(cfg.apiKey)}`;
    const resp = await fetch(endpoint, { signal: AbortSignal.timeout(2000) });
    if (!resp.ok) {
      redirectsCache = { expiresAt: now + 60_000, map: {} };
      return {};
    }
    const json = (await resp.json()) as {
      fields?: {
        redirects?: {
          mapValue?: { fields?: Record<string, { stringValue?: string }> };
        };
      };
    };
    const rawFields = json.fields?.redirects?.mapValue?.fields || {};
    const map: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawFields)) {
      if (typeof v?.stringValue === 'string' && v.stringValue.trim()) {
        map[k] = v.stringValue.trim();
      }
    }
    redirectsCache = { expiresAt: now + 60_000, map };
    return map;
  } catch {
    return {};
  }
}

function resolveRequestOrigin(req: express.Request): string {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .split(',')[0]
    .trim();
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || '')
    .split(',')[0]
    .trim();
  const envUrl = process.env.APP_URL ? process.env.APP_URL.replace(/\/+$/, '') : '';
  return envUrl || (host ? `${forwardedProto}://${host}` : '');
}

function buildSeoDescription(item: PublicSoftwareMeta): string {
  const downloads = `${item.downloadsCount.toLocaleString('en-US')} downloads`;
  const priceLabel = item.price > 0 ? `$${item.price}` : 'Free';
  const specs = [item.platform, item.fileType, item.fileSize].filter(Boolean).join(' · ');
  const base = [item.tagline, specs, downloads, priceLabel].filter(Boolean).join(' • ');
  if (base.length <= 165) return base;
  const suffix = ` • ${downloads} • ${priceLabel}`;
  const maxTaglineLen = Math.max(40, 162 - suffix.length);
  return `${item.tagline.slice(0, maxTaglineLen).trim()}...${suffix}`;
}

function resolveFallbackOgImagePath(): string | null {
  const distImg = path.resolve(__dirname, 'dist', 'og-preview.png');
  if (fs.existsSync(distImg)) return distImg;
  const pubImg = path.resolve(__dirname, 'public', 'og-preview.png');
  if (fs.existsSync(pubImg)) return pubImg;
  return null;
}

const OWNER_EMAILS: string[] = Array.from(
  new Set(
    [
      'obaedulhaque19@gmail.com',
      'toolpotro.allsoftware.service@gmail.com',
      ...(process.env.VITE_ADMIN_EMAIL
        ? String(process.env.VITE_ADMIN_EMAIL)
            .split(',')
            .map((e) => e.trim().toLowerCase())
            .filter(Boolean)
        : []),
    ].map((e) => e.toLowerCase())
  )
);

function decodeVerifiedTokenSignInProvider(idToken: string): string {
  try {
    const parts = idToken.split('.');
    if (parts.length !== 3) return '';
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf-8')) as {
      firebase?: { sign_in_provider?: string };
    };
    return String(payload.firebase?.sign_in_provider || '').toLowerCase();
  } catch {
    return '';
  }
}

let cachedAuthSaToken: { token: string; expiresAtMs: number } | null = null;

async function getFirebaseAuthAdminAccessToken(): Promise<string | null> {
  const creds = parseServiceAccountCreds();
  if (!creds) return null;
  const now = Date.now();
  if (cachedAuthSaToken && cachedAuthSaToken.expiresAtMs > now + 60_000) {
    return cachedAuthSaToken.token;
  }
  try {
    const iat = Math.floor(now / 1000);
    const exp = iat + 3500;
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const claimSet = Buffer.from(
      JSON.stringify({
        iss: creds.client_email,
        scope:
          'https://www.googleapis.com/auth/identitytoolkit https://www.googleapis.com/auth/datastore',
        aud: creds.token_uri || 'https://oauth2.googleapis.com/token',
        exp,
        iat,
      })
    ).toString('base64url');
    const unsigned = `${header}.${claimSet}`;
    const signature = crypto
      .createSign('RSA-SHA256')
      .update(unsigned)
      .sign(creds.private_key, 'base64url');
    const jwt = `${unsigned}.${signature}`;

    const resp = await fetch(creds.token_uri || 'https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: jwt,
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { access_token?: string; expires_in?: number };
    if (data.access_token) {
      cachedAuthSaToken = {
        token: data.access_token,
        expiresAtMs: now + (data.expires_in || 3600) * 1000,
      };
      return data.access_token;
    }
  } catch {
    return null;
  }
  return null;
}

async function fetchModeratorDocViaServiceAccount(
  uid: string
): Promise<{ role: string; active: boolean; email: string } | null> {
  const cfg = getFirebasePublicConfig();
  const saToken = await getFirebaseAdminAccessToken();
  if (!cfg.projectId || !saToken || !uid) return null;
  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      cfg.projectId
    )}/databases/${encodeURIComponent(cfg.databaseId)}/documents/admins/${encodeURIComponent(uid)}`;
    const resp = await fetch(endpoint, {
      headers: { Authorization: `Bearer ${saToken}` },
      signal: AbortSignal.timeout(4000),
    });
    if (!resp.ok) return null;
    const doc = (await resp.json()) as {
      fields?: {
        role?: { stringValue?: string };
        active?: { booleanValue?: boolean };
        email?: { stringValue?: string };
      };
    };
    const f = doc.fields || {};
    return {
      role: f.role?.stringValue || '',
      active: f.active?.booleanValue === true,
      email: (f.email?.stringValue || '').toLowerCase(),
    };
  } catch {
    return null;
  }
}

async function verifyAdminToken(authHeader?: string): Promise<{
  ok: boolean;
  role?: 'owner' | 'moderator';
  uid?: string;
  email?: string;
  error?: string;
}> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, error: 'Missing Authorization Bearer token' };
  }
  const idToken = authHeader.slice(7).trim();
  const apiKey = getFirebaseApiKey();
  if (!apiKey) {
    return { ok: false, error: 'Firebase API key not configured on server' };
  }

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) {
      return { ok: false, error: 'Invalid or expired Firebase Auth token' };
    }
    const data = (await resp.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        disabled?: boolean;
      }>;
    };
    const user = data.users?.[0];
    if (!user || !user.localId || user.disabled) {
      return { ok: false, error: 'Forbidden: Account unavailable or disabled' };
    }
    const email = (user.email || '').toLowerCase();
    // Safe to inspect sign_in_provider claim ONLY after Firebase Auth validated this exact idToken
    const signInProvider = decodeVerifiedTokenSignInProvider(idToken);

    if (user.emailVerified && OWNER_EMAILS.includes(email)) {
      return { ok: true, role: 'owner', uid: user.localId, email };
    }

    // Moderators MUST authenticate via Email/Password (Google Sign-In is explicitly blocked)
    if (signInProvider === 'password') {
      const modDoc = await fetchModeratorDocViaServiceAccount(user.localId);
      if (modDoc && modDoc.role === 'moderator' && modDoc.active) {
        return { ok: true, role: 'moderator', uid: user.localId, email };
      }
    }

    return { ok: false, error: 'Forbidden: Authorized owner or active moderator access required' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Token verification failed' };
  }
}

function getGitHubConfig() {
  const token = process.env.GITHUB_TOKEN || '';
  const owner = process.env.GITHUB_REPO_OWNER || '';
  const repo = process.env.GITHUB_REPO_NAME || '';
  const tag = process.env.GITHUB_RELEASE_TAG || 'toolpotro-assets';
  return { token, owner, repo, tag, configured: Boolean(token && owner && repo) };
}

async function getOrCreateRelease(owner: string, repo: string, tag: string, token: string) {
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'Toolpotro-Distribution-Server',
  };

  const getRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/releases/tags/${encodeURIComponent(tag)}`,
    { headers }
  );

  if (getRes.ok) {
    return (await getRes.json()) as { id: number; upload_url: string; assets?: Array<{ id: number; browser_download_url: string }> };
  }

  if (getRes.status !== 404) {
    const errText = await getRes.text();
    throw new Error(`GitHub Release lookup failed (${getRes.status}): ${errText}`);
  }

  const createRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/releases`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tag_name: tag,
      name: 'Toolpotro Distribution Assets',
      body: 'Automated software packages and preview images managed by Toolpotro.',
      draft: false,
      prerelease: false,
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Failed to create GitHub Release (${createRes.status}): ${errText}`);
  }

  return (await createRes.json()) as { id: number; upload_url: string; assets?: Array<{ id: number; browser_download_url: string }> };
}

async function requireAdminMiddleware(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const authCheck = await verifyAdminToken(req.headers.authorization);
  if (!authCheck.ok) {
    return res.status(403).json({ error: authCheck.error });
  }
  (req as express.Request & { staffAuth?: { role: 'owner' | 'moderator'; uid: string; email: string } }).staffAuth = {
    role: authCheck.role!,
    uid: authCheck.uid!,
    email: authCheck.email!,
  };
  return next();
}

async function requireOwnerMiddleware(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const authCheck = await verifyAdminToken(req.headers.authorization);
  if (!authCheck.ok || authCheck.role !== 'owner') {
    return res.status(403).json({ error: 'Forbidden: Owner access required' });
  }
  (req as express.Request & { staffAuth?: { role: 'owner' | 'moderator'; uid: string; email: string } }).staffAuth = {
    role: 'owner',
    uid: authCheck.uid!,
    email: authCheck.email!,
  };
  return next();
}

// ---------------------------------------------------------------------------
// Automated bKash / Nagad SMS Inbox & License Verification Helpers
// ---------------------------------------------------------------------------
interface StoredSmsReceipt {
  trxId: string;
  provider: 'bkash' | 'nagad';
  sender: string;
  amount: number;
  senderPhone: string;
  rawMessage: string;
  receivedAtMs: number;
  matchedOrderId?: string;
  matchedLicenseKey?: string;
  status: 'unused' | 'matched' | 'ignored';
  syncedToFirestore?: boolean;
}

interface SmsStateStore {
  receipts: Record<string, StoredSmsReceipt>;
  verifiedKeys: Record<string, { trxId: string; amount: number; matchedAtMs: number }>;
}

const SMS_STATE_PATH = '/tmp/toolpotro-sms-state.json';
let smsStateMemory: SmsStateStore | null = null;

function loadSmsState(): SmsStateStore {
  if (smsStateMemory) return smsStateMemory;
  try {
    if (fs.existsSync(SMS_STATE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(SMS_STATE_PATH, 'utf-8')) as Partial<SmsStateStore>;
      smsStateMemory = {
        receipts: parsed.receipts && typeof parsed.receipts === 'object' ? parsed.receipts : {},
        verifiedKeys:
          parsed.verifiedKeys && typeof parsed.verifiedKeys === 'object' ? parsed.verifiedKeys : {},
      };
      return smsStateMemory;
    }
  } catch {
    // Fallback to empty state
  }
  smsStateMemory = { receipts: {}, verifiedKeys: {} };
  return smsStateMemory;
}

function saveSmsState(state: SmsStateStore) {
  smsStateMemory = state;
  // Prune to latest 500 receipts to keep memory tiny
  const keys = Object.keys(state.receipts);
  if (keys.length > 500) {
    keys
      .sort((a, b) => (state.receipts[a]?.receivedAtMs || 0) - (state.receipts[b]?.receivedAtMs || 0))
      .slice(0, keys.length - 500)
      .forEach((oldKey) => delete state.receipts[oldKey]);
  }
  try {
    fs.writeFileSync(SMS_STATE_PATH, JSON.stringify(state), 'utf-8');
  } catch {
    // Non-fatal on read-only environments
  }
}

interface ServiceAccountCreds {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

let cachedSaToken: { token: string; expiresAtMs: number } | null = null;
let lastFirestoreSyncError: string | null = null;

function parseServiceAccountCreds(): ServiceAccountCreds | null {
  let raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return null;

  // Strip accidental surrounding quotes from env UI paste
  if (
    (raw.startsWith('"') && raw.endsWith('"')) ||
    (raw.startsWith("'") && raw.endsWith("'"))
  ) {
    raw = raw.slice(1, -1).trim();
  }

  // Support base64-encoded service account JSON if provided
  if (!raw.startsWith('{')) {
    try {
      const decoded = Buffer.from(raw, 'base64').toString('utf-8').trim();
      if (decoded.startsWith('{')) raw = decoded;
    } catch {
      // Fall through to JSON.parse
    }
  }

  try {
    const parsed = JSON.parse(raw) as Partial<ServiceAccountCreds>;
    if (parsed.client_email && parsed.private_key) {
      return {
        client_email: parsed.client_email,
        private_key: parsed.private_key.replace(/\\n/g, '\n'),
        token_uri: parsed.token_uri || 'https://oauth2.googleapis.com/token',
      };
    }
  } catch {
    return null;
  }
  return null;
}

async function getFirebaseAdminAccessToken(): Promise<string | null> {
  const creds = parseServiceAccountCreds();
  if (!creds) return null;
  const now = Date.now();
  if (cachedSaToken && cachedSaToken.expiresAtMs > now + 60_000) {
    return cachedSaToken.token;
  }
  try {
    const iat = Math.floor(now / 1000);
    const exp = iat + 3500;
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const claimSet = Buffer.from(
      JSON.stringify({
        iss: creds.client_email,
        scope: 'https://www.googleapis.com/auth/datastore',
        aud: creds.token_uri || 'https://oauth2.googleapis.com/token',
        exp,
        iat,
      })
    ).toString('base64url');
    const unsigned = `${header}.${claimSet}`;
    const signature = crypto.createSign('RSA-SHA256').update(unsigned).sign(creds.private_key, 'base64url');
    const jwt = `${unsigned}.${signature}`;

    const resp = await fetch(creds.token_uri || 'https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: jwt,
      }),
      signal: AbortSignal.timeout(4000),
    });
    if (!resp.ok) {
      lastFirestoreSyncError = `OAuth token request failed (${resp.status})`;
      return null;
    }
    const data = (await resp.json()) as { access_token?: string; expires_in?: number };
    if (data.access_token) {
      cachedSaToken = {
        token: data.access_token,
        expiresAtMs: now + (data.expires_in || 3600) * 1000,
      };
      return data.access_token;
    }
  } catch (err) {
    lastFirestoreSyncError = err instanceof Error ? err.message : 'OAuth token error';
    return null;
  }
  return null;
}

function normalizeBdPhone(phone: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.startsWith('880') && digits.length === 13) {
    return digits.slice(2);
  }
  if (digits.startsWith('1') && digits.length === 10) {
    return `0${digits}`;
  }
  return digits;
}

type SmsMismatchReason =
  | 'already_used'
  | 'provider_mismatch'
  | 'phone_mismatch'
  | 'insufficient_amount';

function evaluateSmsMatch(params: {
  receipt: StoredSmsReceipt;
  expectedProvider?: string;
  expectedPhone?: string;
  expectedAmount: number;
  targetOrderId?: string;
  targetLicenseKey?: string;
}): { ok: boolean; reason?: SmsMismatchReason } {
  const {
    receipt,
    expectedProvider,
    expectedPhone,
    expectedAmount,
    targetOrderId,
    targetLicenseKey,
  } = params;

  if (receipt.status === 'ignored') {
    return { ok: false, reason: 'already_used' };
  }

  if (receipt.status === 'matched') {
    const matchesTargetKey =
      Boolean(targetLicenseKey) &&
      Boolean(receipt.matchedLicenseKey) &&
      receipt.matchedLicenseKey === targetLicenseKey;
    const matchesTargetOrder =
      Boolean(targetOrderId) &&
      Boolean(receipt.matchedOrderId) &&
      receipt.matchedOrderId === targetOrderId;

    if (!matchesTargetKey && !matchesTargetOrder) {
      return { ok: false, reason: 'already_used' };
    }
    if (
      targetLicenseKey &&
      receipt.matchedLicenseKey &&
      receipt.matchedLicenseKey !== targetLicenseKey
    ) {
      return { ok: false, reason: 'already_used' };
    }
    if (
      targetOrderId &&
      receipt.matchedOrderId &&
      receipt.matchedOrderId !== targetOrderId
    ) {
      return { ok: false, reason: 'already_used' };
    }
  }

  const cleanExpectedProvider = String(expectedProvider || '').trim().toLowerCase();
  if (
    cleanExpectedProvider &&
    (cleanExpectedProvider === 'bkash' || cleanExpectedProvider === 'nagad') &&
    receipt.provider !== cleanExpectedProvider
  ) {
    return { ok: false, reason: 'provider_mismatch' };
  }

  const normExpectedPhone = normalizeBdPhone(expectedPhone || '');
  const normSmsPhone = normalizeBdPhone(receipt.senderPhone || '');
  if (!normExpectedPhone || !normSmsPhone || normExpectedPhone.length < 6 || normExpectedPhone !== normSmsPhone) {
    return { ok: false, reason: 'phone_mismatch' };
  }

  if (Number(receipt.amount) + 0.0001 < Number(expectedAmount)) {
    return { ok: false, reason: 'insufficient_amount' };
  }

  return { ok: true };
}

const trxLockQueues = new Map<string, Promise<void>>();
async function withTrxLock<T>(trxId: string, fn: () => Promise<T>): Promise<T> {
  const key = trxId.toUpperCase().trim() || '__empty__';
  const prev = trxLockQueues.get(key) || Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((res) => {
    release = res;
  });
  const chain = prev.then(() => gate);
  trxLockQueues.set(key, chain);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (trxLockQueues.get(key) === chain) {
      trxLockQueues.delete(key);
    }
  }
}

interface FirestoreLicenseDoc {
  licenseKey: string;
  orderId: string;
  softwareId: string;
  softwareName: string;
  planId?: string;
  planName: string;
  durationDays: number;
  currency: string;
  amount: number;
  originalAmount?: number;
  discountAmount?: number;
  couponCode?: string;
  pricingSource?: 'server' | 'legacy';
  paymentMethod?: 'bkash' | 'nagad' | 'free';
  senderPhone?: string;
  trxId: string;
  resubmittedTrxId?: string;
  resubmittedPhone?: string;
  resubmittedPaymentMethod?: 'bkash' | 'nagad' | 'free';
  status: 'provisional' | 'verified' | 'payment_required' | 'revoked';
  graceUntilMs: number;
  expiresAtMs: number;
  maxDevices: number;
  boundDevices: string[];
  maxTransfersPerMonth?: number;
  transferCount: number;
  transferWindowStartMs: number;
  lastTransferredAtMs: number;
}

// ---------------------------------------------------------------------------
// 24-Hour Lazy Server RAM Cache for License Verification
// (Zero idle reads; evicted immediately on transfer, promotion, or admin edit)
// ---------------------------------------------------------------------------
const LICENSE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const LICENSE_CACHE_MAX_ENTRIES = 5000;
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const DEFAULT_MAX_TRANSFERS_PER_MONTH = 3;

const licenseDocCache = new Map<string, { expiresAtMs: number; doc: FirestoreLicenseDoc }>();

function getCachedLicenseDoc(licenseKey: string): FirestoreLicenseDoc | null {
  const key = licenseKey.toUpperCase().trim();
  const entry = licenseDocCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAtMs) {
    licenseDocCache.delete(key);
    return null;
  }
  return entry.doc;
}

function setCachedLicenseDoc(doc: FirestoreLicenseDoc) {
  const key = doc.licenseKey.toUpperCase().trim();
  if (!key) return;
  if (licenseDocCache.size >= LICENSE_CACHE_MAX_ENTRIES && !licenseDocCache.has(key)) {
    const oldestKey = licenseDocCache.keys().next().value;
    if (oldestKey) licenseDocCache.delete(oldestKey);
  }
  licenseDocCache.set(key, {
    expiresAtMs: Date.now() + LICENSE_CACHE_TTL_MS,
    doc: {
      ...doc,
      boundDevices: [...doc.boundDevices],
    },
  });
}

function invalidateLicenseCache(licenseKey?: string) {
  if (!licenseKey) {
    licenseDocCache.clear();
    return;
  }
  licenseDocCache.delete(licenseKey.toUpperCase().trim());
}

const licenseLockQueues = new Map<string, Promise<void>>();
async function withLicenseLock<T>(licenseKey: string, fn: () => Promise<T>): Promise<T> {
  const key = licenseKey.toUpperCase().trim() || '__empty__';
  const prev = licenseLockQueues.get(key) || Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((res) => {
    release = res;
  });
  const chain = prev.then(() => gate);
  licenseLockQueues.set(key, chain);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (licenseLockQueues.get(key) === chain) {
      licenseLockQueues.delete(key);
    }
  }
}

async function fetchLicenseDoc(
  licenseKey: string,
  options?: { bypassCache?: boolean }
): Promise<FirestoreLicenseDoc | null> {
  if (!/^[A-Z0-9-]{8,64}$/.test(licenseKey)) return null;

  if (!options?.bypassCache) {
    const cached = getCachedLicenseDoc(licenseKey);
    if (cached) return cached;
  }

  const cfg = getFirebasePublicConfig();
  if (!cfg.apiKey || !cfg.projectId) return null;

  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      cfg.projectId
    )}/databases/${encodeURIComponent(cfg.databaseId)}/documents/licenses/${encodeURIComponent(
      licenseKey
    )}?key=${encodeURIComponent(cfg.apiKey)}`;
    const resp = await fetch(endpoint, { signal: AbortSignal.timeout(3000) });
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      fields?: Record<
        string,
        {
          stringValue?: string;
          integerValue?: string;
          doubleValue?: number;
          arrayValue?: { values?: Array<{ stringValue?: string }> };
        }
      >;
    };
    const f = json.fields;
    if (!f) return null;
    const statusRaw = f.status?.stringValue || 'provisional';
    const status = (
      ['provisional', 'verified', 'payment_required', 'revoked'].includes(statusRaw)
        ? statusRaw
        : 'provisional'
    ) as FirestoreLicenseDoc['status'];

    const methodRaw = f.paymentMethod?.stringValue;
    const resubMethodRaw = f.resubmittedPaymentMethod?.stringValue;

    const pricingSourceRaw = f.pricingSource?.stringValue;
    const parsedDoc: FirestoreLicenseDoc = {
      licenseKey: f.licenseKey?.stringValue || licenseKey,
      orderId: f.orderId?.stringValue || '',
      softwareId: f.softwareId?.stringValue || '',
      softwareName: f.softwareName?.stringValue || 'Toolpotro Software',
      planId: f.planId?.stringValue || undefined,
      planName: f.planName?.stringValue || 'Standard',
      durationDays: Number(f.durationDays?.integerValue ?? 0),
      currency: f.currency?.stringValue || 'BDT',
      amount: Number(f.amount?.doubleValue ?? f.amount?.integerValue ?? 0),
      originalAmount:
        f.originalAmount !== undefined
          ? Number(f.originalAmount?.doubleValue ?? f.originalAmount?.integerValue ?? 0)
          : undefined,
      discountAmount:
        f.discountAmount !== undefined
          ? Number(f.discountAmount?.doubleValue ?? f.discountAmount?.integerValue ?? 0)
          : undefined,
      couponCode: f.couponCode?.stringValue?.toUpperCase().trim() || undefined,
      pricingSource:
        pricingSourceRaw === 'server' || pricingSourceRaw === 'legacy'
          ? pricingSourceRaw
          : undefined,
      paymentMethod:
        methodRaw === 'bkash' || methodRaw === 'nagad' || methodRaw === 'free'
          ? methodRaw
          : undefined,
      senderPhone: f.senderPhone?.stringValue?.trim() || undefined,
      trxId: (f.trxId?.stringValue || '').toUpperCase().trim(),
      resubmittedTrxId: (f.resubmittedTrxId?.stringValue || '').toUpperCase().trim() || undefined,
      resubmittedPhone: f.resubmittedPhone?.stringValue?.trim() || undefined,
      resubmittedPaymentMethod:
        resubMethodRaw === 'bkash' || resubMethodRaw === 'nagad' || resubMethodRaw === 'free'
          ? resubMethodRaw
          : undefined,
      status,
      graceUntilMs: Number(f.graceUntilMs?.integerValue ?? 0),
      expiresAtMs: Number(f.expiresAtMs?.integerValue ?? 0),
      maxDevices: Math.max(1, Number(f.maxDevices?.integerValue ?? 1)),
      boundDevices: (f.boundDevices?.arrayValue?.values || [])
        .map((v) => v.stringValue || '')
        .filter(Boolean),
      maxTransfersPerMonth:
        f.maxTransfersPerMonth !== undefined
          ? Math.max(0, Math.min(100, Math.floor(Number(f.maxTransfersPerMonth.integerValue ?? f.maxTransfersPerMonth.doubleValue ?? DEFAULT_MAX_TRANSFERS_PER_MONTH))))
          : undefined,
      transferCount: Math.max(0, Math.floor(Number(f.transferCount?.integerValue ?? 0))),
      transferWindowStartMs: Math.max(0, Math.floor(Number(f.transferWindowStartMs?.integerValue ?? 0))),
      lastTransferredAtMs: Math.max(0, Math.floor(Number(f.lastTransferredAtMs?.integerValue ?? 0))),
    };

    setCachedLicenseDoc(parsedDoc);
    return parsedDoc;
  } catch {
    return null;
  }
}

async function updateLicenseDevicesViaServiceAccount(params: {
  licenseKey: string;
  boundDevices: string[];
  transferCount: number;
  transferWindowStartMs: number;
  lastTransferredAtMs: number;
}): Promise<boolean> {
  const token = await getFirebaseAdminAccessToken();
  if (!token) return false;
  const cfg = getFirebasePublicConfig();
  if (!cfg.projectId) return false;

  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId
  )}/databases/${encodeURIComponent(cfg.databaseId)}/documents`;
  const nowIso = new Date().toISOString();

  try {
    const resp = await fetch(
      `${baseUrl}/licenses/${encodeURIComponent(
        params.licenseKey
      )}?updateMask.fieldPaths=boundDevices&updateMask.fieldPaths=transferCount&updateMask.fieldPaths=transferWindowStartMs&updateMask.fieldPaths=lastTransferredAtMs&updateMask.fieldPaths=updatedAt`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fields: {
            boundDevices: {
              arrayValue: {
                values: params.boundDevices.map((d) => ({ stringValue: d })),
              },
            },
            transferCount: { integerValue: String(params.transferCount) },
            transferWindowStartMs: { integerValue: String(params.transferWindowStartMs) },
            lastTransferredAtMs: { integerValue: String(params.lastTransferredAtMs) },
            updatedAt: { timestampValue: nowIso },
          },
        }),
        signal: AbortSignal.timeout(4000),
      }
    );
    return resp.ok;
  } catch {
    return false;
  }
}

interface FirestoreOrderPaymentMeta {
  orderId: string;
  softwareId: string;
  planId?: string;
  planName?: string;
  durationDays?: number;
  currency: 'BDT' | 'USD';
  amount: number;
  originalAmount?: number;
  discountAmount?: number;
  couponCode?: string;
  pricingSource?: 'server' | 'legacy';
  paymentMethod?: string;
  senderPhone?: string;
  status?: string;
  licenseKey?: string;
  orderType?: 'new' | 'renewal';
  renewalApplied?: boolean;
  expiresAtMs?: number;
  updateTime?: string;
}

async function fetchOrderPaymentMeta(
  orderId: string
): Promise<FirestoreOrderPaymentMeta | null> {
  if (!orderId || !/^[a-zA-Z0-9_-]{1,128}$/.test(orderId)) return null;
  const token = await getFirebaseAdminAccessToken();
  if (!token) return null;
  const cfg = getFirebasePublicConfig();
  if (!cfg.projectId) return null;

  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      cfg.projectId
    )}/databases/${encodeURIComponent(cfg.databaseId)}/documents/orders/${encodeURIComponent(orderId)}`;
    const resp = await fetch(endpoint, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(3000),
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      updateTime?: string;
      fields?: Record<
        string,
        { stringValue?: string; integerValue?: string; doubleValue?: number; booleanValue?: boolean }
      >;
    };
    const f = json.fields;
    if (!f) return null;
    const pricingSourceRaw = f.pricingSource?.stringValue;
    const orderTypeRaw = f.orderType?.stringValue;
    return {
      orderId,
      softwareId: f.softwareId?.stringValue || '',
      planId: f.planId?.stringValue || undefined,
      planName: f.planName?.stringValue || undefined,
      durationDays:
        f.durationDays !== undefined
          ? Number(f.durationDays?.integerValue ?? f.durationDays?.doubleValue ?? 0)
          : undefined,
      currency: f.currency?.stringValue === 'USD' ? 'USD' : 'BDT',
      amount: Number(f.amount?.doubleValue ?? f.amount?.integerValue ?? 0),
      originalAmount:
        f.originalAmount !== undefined
          ? Number(f.originalAmount?.doubleValue ?? f.originalAmount?.integerValue ?? 0)
          : undefined,
      discountAmount:
        f.discountAmount !== undefined
          ? Number(f.discountAmount?.doubleValue ?? f.discountAmount?.integerValue ?? 0)
          : undefined,
      couponCode: f.couponCode?.stringValue?.toUpperCase().trim() || undefined,
      pricingSource:
        pricingSourceRaw === 'server' || pricingSourceRaw === 'legacy'
          ? pricingSourceRaw
          : undefined,
      paymentMethod: f.paymentMethod?.stringValue?.trim().toLowerCase(),
      senderPhone: f.senderPhone?.stringValue?.trim(),
      status: f.status?.stringValue || undefined,
      licenseKey: f.licenseKey?.stringValue?.trim().toUpperCase() || undefined,
      orderType: orderTypeRaw === 'renewal' ? 'renewal' : orderTypeRaw === 'new' ? 'new' : undefined,
      renewalApplied: f.renewalApplied?.booleanValue === true,
      expiresAtMs:
        f.expiresAtMs !== undefined
          ? Number(f.expiresAtMs?.integerValue ?? f.expiresAtMs?.doubleValue ?? 0)
          : undefined,
      updateTime: json.updateTime,
    };
  } catch {
    return null;
  }
}

async function fetchSmsTransactionDocWithMeta(
  trxId: string
): Promise<{ receipt: StoredSmsReceipt; updateTime?: string } | null> {
  const token = await getFirebaseAdminAccessToken();
  if (!token) return null;
  const cfg = getFirebasePublicConfig();
  if (!cfg.projectId) return null;

  const safeDocId = trxId.replace(/[^a-zA-Z0-9_-]/g, '_');
  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      cfg.projectId
    )}/databases/${encodeURIComponent(cfg.databaseId)}/documents/smsTransactions/${encodeURIComponent(safeDocId)}`;
    const resp = await fetch(endpoint, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(3000),
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      updateTime?: string;
      fields?: Record<
        string,
        { stringValue?: string; integerValue?: string; doubleValue?: number }
      >;
    };
    const f = json.fields;
    if (!f) return null;
    const provRaw = (f.provider?.stringValue || '').toLowerCase();
    const provider: 'bkash' | 'nagad' = provRaw === 'nagad' ? 'nagad' : 'bkash';
    const statusRaw = f.status?.stringValue || 'unused';
    const status: StoredSmsReceipt['status'] =
      statusRaw === 'matched' || statusRaw === 'ignored' ? statusRaw : 'unused';

    return {
      updateTime: json.updateTime,
      receipt: {
        trxId: (f.trxId?.stringValue || trxId).toUpperCase().trim(),
        provider,
        sender: f.sender?.stringValue || provider,
        amount: Number(f.amount?.doubleValue ?? f.amount?.integerValue ?? 0),
        senderPhone: f.senderPhone?.stringValue || '',
        rawMessage: f.rawMessage?.stringValue || '',
        receivedAtMs: Number(f.receivedAtMs?.integerValue ?? Date.now()),
        matchedOrderId: f.matchedOrderId?.stringValue || undefined,
        matchedLicenseKey: f.matchedLicenseKey?.stringValue || undefined,
        status,
        syncedToFirestore: true,
      },
    };
  } catch {
    return null;
  }
}

async function fetchSmsTransactionFromFirestore(trxId: string): Promise<StoredSmsReceipt | null> {
  const res = await fetchSmsTransactionDocWithMeta(trxId);
  return res ? res.receipt : null;
}

// ---------------------------------------------------------------------------
// Authoritative Server-Side Pricing & Coupon Helpers
// ---------------------------------------------------------------------------
function roundMoney2(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.round(val * 100) / 100);
}

function getTodayInDhakaYmd(): string {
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
}

function generateSecureLicenseKey(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(12);
  const seg = (offset: number) =>
    Array.from({ length: 4 }, (_, i) => alphabet[bytes[offset + i] % alphabet.length]).join('');
  return `TP-${seg(0)}-${seg(4)}-${seg(8)}`;
}

function generateSecureOrderId(nowMs: number): string {
  const suffix = crypto.randomBytes(4).toString('hex');
  return `ord_${nowMs}_${suffix}`;
}

interface FirestorePlanRecord {
  id: string;
  name: string;
  durationDays: number;
  price: number;
}

interface FirestoreSoftwarePricingDoc {
  id: string;
  name: string;
  platform: string;
  status: string;
  pricingMode: 'free' | 'paid_download' | 'freemium_license';
  currency: 'BDT' | 'USD';
  price: number;
  plans: FirestorePlanRecord[];
  gracePeriodHours?: number;
  maxDevices: number;
  maxTransfersPerMonth: number;
}

interface FirestoreCouponDoc {
  code: string;
  discountType: 'percentage' | 'flat';
  discountValue: number;
  scope: 'all' | 'specific';
  targetSoftwareIds: string[];
  expiryDate: string;
  usageLimit: number;
  usedCount: number;
  active: boolean;
  updateTime?: string;
}

interface FirestoreRestValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  arrayValue?: { values?: FirestoreRestValue[] };
  mapValue?: { fields?: Record<string, FirestoreRestValue> };
}

function readNum(v?: FirestoreRestValue, fallback = 0): number {
  if (!v) return fallback;
  const raw = v.doubleValue ?? v.integerValue;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

async function fetchSoftwareDocFresh(softwareId: string): Promise<FirestoreSoftwarePricingDoc | null> {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(softwareId)) return null;
  const cfg = getFirebasePublicConfig();
  if (!cfg.projectId || !cfg.apiKey) return null;

  const token = await getFirebaseAdminAccessToken();
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId
  )}/databases/${encodeURIComponent(cfg.databaseId)}/documents/software/${encodeURIComponent(
    softwareId
  )}`;
  const endpoint = token ? baseUrl : `${baseUrl}?key=${encodeURIComponent(cfg.apiKey)}`;

  try {
    const resp = await fetch(endpoint, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      signal: AbortSignal.timeout(3500),
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as { fields?: Record<string, FirestoreRestValue> };
    const f = json.fields;
    if (!f) return null;

    const plansRaw = f.plans?.arrayValue?.values || [];
    const plans: FirestorePlanRecord[] = [];
    for (const pVal of plansRaw) {
      const pf = pVal.mapValue?.fields;
      if (!pf) continue;
      const pName = String(pf.name?.stringValue || '').trim();
      if (!pName) continue;
      plans.push({
        id: String(pf.id?.stringValue || '').trim() || pName.toLowerCase().replace(/[^a-z0-9_-]+/g, '_'),
        name: pName.slice(0, 80),
        durationDays: Math.max(0, Math.min(36500, Math.floor(readNum(pf.durationDays, 365)))),
        price: roundMoney2(readNum(pf.price, 0)),
      });
    }

    const modeRaw = f.pricingMode?.stringValue;
    const pricingMode: FirestoreSoftwarePricingDoc['pricingMode'] =
      modeRaw === 'free' || modeRaw === 'freemium_license' || modeRaw === 'paid_download'
        ? modeRaw
        : readNum(f.price, 0) > 0
        ? 'paid_download'
        : 'free';

    const graceVal = f.gracePeriodHours;
    const gracePeriodHours =
      graceVal !== undefined ? Math.max(0, Math.min(168, readNum(graceVal, 2))) : undefined;

    return {
      id: softwareId,
      name: String(f.name?.stringValue || 'Toolpotro Software').slice(0, 120),
      platform: String(f.platform?.stringValue || 'Cross-Platform').slice(0, 40),
      status: String(f.status?.stringValue || 'active'),
      pricingMode,
      currency: f.currency?.stringValue === 'USD' ? 'USD' : 'BDT',
      price: roundMoney2(readNum(f.price, 0)),
      plans,
      gracePeriodHours,
      maxDevices: Math.max(1, Math.min(50, Math.floor(readNum(f.maxDevices, 1)))),
      maxTransfersPerMonth:
        f.maxTransfersPerMonth !== undefined
          ? Math.max(0, Math.min(100, Math.floor(readNum(f.maxTransfersPerMonth, DEFAULT_MAX_TRANSFERS_PER_MONTH))))
          : DEFAULT_MAX_TRANSFERS_PER_MONTH,
    };
  } catch {
    return null;
  }
}

async function fetchCouponDocFresh(couponCode: string): Promise<FirestoreCouponDoc | null> {
  const clean = couponCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!clean || clean.length < 2 || clean.length > 40) return null;
  const cfg = getFirebasePublicConfig();
  if (!cfg.projectId || !cfg.apiKey) return null;

  const token = await getFirebaseAdminAccessToken();
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId
  )}/databases/${encodeURIComponent(cfg.databaseId)}/documents/coupons/${encodeURIComponent(clean)}`;
  const endpoint = token ? baseUrl : `${baseUrl}?key=${encodeURIComponent(cfg.apiKey)}`;

  try {
    const resp = await fetch(endpoint, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      signal: AbortSignal.timeout(3500),
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      updateTime?: string;
      fields?: Record<string, FirestoreRestValue>;
    };
    const f = json.fields;
    if (!f) return null;
    const targetIds = (f.targetSoftwareIds?.arrayValue?.values || [])
      .map((v) => v.stringValue || '')
      .filter(Boolean);
    return {
      code: String(f.code?.stringValue || clean).toUpperCase().trim(),
      discountType: f.discountType?.stringValue === 'flat' ? 'flat' : 'percentage',
      discountValue: readNum(f.discountValue, 0),
      scope: f.scope?.stringValue === 'specific' ? 'specific' : 'all',
      targetSoftwareIds: targetIds,
      expiryDate: String(f.expiryDate?.stringValue || '').trim(),
      usageLimit: Math.max(0, Math.floor(readNum(f.usageLimit, 0))),
      usedCount: Math.max(0, Math.floor(readNum(f.usedCount, 0))),
      active: Boolean(f.active?.booleanValue),
      updateTime: json.updateTime,
    };
  } catch {
    return null;
  }
}

let cachedDefaultGraceHours: { value: number; expiresAtMs: number } | null = null;
async function fetchDefaultGraceHoursCached(): Promise<number> {
  const now = Date.now();
  if (cachedDefaultGraceHours && cachedDefaultGraceHours.expiresAtMs > now) {
    return cachedDefaultGraceHours.value;
  }
  const cfg = getFirebasePublicConfig();
  if (!cfg.projectId || !cfg.apiKey) return 2;
  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      cfg.projectId
    )}/databases/${encodeURIComponent(cfg.databaseId)}/documents/settings/payment?key=${encodeURIComponent(
      cfg.apiKey
    )}`;
    const resp = await fetch(endpoint, { signal: AbortSignal.timeout(2500) });
    if (!resp.ok) {
      cachedDefaultGraceHours = { value: 2, expiresAtMs: now + 60_000 };
      return 2;
    }
    const json = (await resp.json()) as { fields?: Record<string, FirestoreRestValue> };
    const val = Math.max(0, Math.min(168, readNum(json.fields?.defaultGraceHours, 2)));
    cachedDefaultGraceHours = { value: val, expiresAtMs: now + 60_000 };
    return val;
  } catch {
    return 2;
  }
}

function evaluateCouponForSoftware(
  coupon: FirestoreCouponDoc | null,
  softwareId: string,
  basePrice: number
):
  | { ok: true; discountAmount: number; finalAmount: number }
  | { ok: false; code: 'coupon_invalid' | 'coupon_expired' | 'coupon_limit_reached' | 'coupon_not_applicable'; message: string } {
  if (!coupon || !coupon.active) {
    return { ok: false, code: 'coupon_invalid', message: 'Invalid or inactive coupon code.' };
  }
  const todayDhaka = getTodayInDhakaYmd();
  if (coupon.expiryDate && coupon.expiryDate < todayDhaka) {
    return { ok: false, code: 'coupon_expired', message: 'This coupon code has expired.' };
  }
  if (coupon.usageLimit <= 0 || coupon.usedCount >= coupon.usageLimit) {
    return { ok: false, code: 'coupon_limit_reached', message: 'This coupon has reached its usage limit.' };
  }
  if (coupon.scope === 'specific' && !coupon.targetSoftwareIds.includes(softwareId)) {
    return {
      ok: false,
      code: 'coupon_not_applicable',
      message: 'This coupon is not valid for the selected software.',
    };
  }
  if (!Number.isFinite(coupon.discountValue) || coupon.discountValue <= 0) {
    return { ok: false, code: 'coupon_invalid', message: 'Invalid coupon discount value.' };
  }
  const discountAmount =
    coupon.discountType === 'percentage'
      ? roundMoney2((basePrice * Math.min(100, coupon.discountValue)) / 100)
      : roundMoney2(Math.min(basePrice, coupon.discountValue));
  const finalAmount = roundMoney2(Math.max(0, basePrice - discountAmount));
  return { ok: true, discountAmount, finalAmount };
}

async function resolveAuthoritativeOrderAmount(params: {
  orderMeta: FirestoreOrderPaymentMeta | null;
  lic: FirestoreLicenseDoc | null;
}): Promise<{ expectedAmount: number; found: boolean; pricingSource?: 'server' | 'legacy' }> {
  const { orderMeta, lic } = params;
  if (!orderMeta && !lic) {
    return { expectedAmount: 0, found: false };
  }

  // Server-locked price snapshot always takes highest precedence (zero extra reads!)
  if (orderMeta?.pricingSource === 'server') {
    return {
      expectedAmount: roundMoney2(orderMeta.amount),
      found: true,
      pricingSource: 'server',
    };
  }
  if (lic?.pricingSource === 'server') {
    return {
      expectedAmount: roundMoney2(lic.amount),
      found: true,
      pricingSource: 'server',
    };
  }

  // Legacy pre-upgrade record: prefer Firestore order doc (admin-read), fallback to license doc.
  // Never accept client-supplied req.body.amount.
  const storedAmount = roundMoney2(orderMeta ? orderMeta.amount : lic ? lic.amount : 0);
  if (storedAmount > 0) {
    return { expectedAmount: storedAmount, found: true, pricingSource: 'legacy' };
  }

  // If a legacy record somehow has amount <= 0, verify against catalog so forged zero-amount cannot pass.
  const softwareId = orderMeta?.softwareId || lic?.softwareId || '';
  if (softwareId) {
    const sw = await fetchSoftwareDocFresh(softwareId);
    if (sw && sw.pricingMode !== 'free') {
      const planId = orderMeta?.planId || lic?.planId;
      const plan =
        sw.plans.length > 0
          ? sw.plans.find((p) => p.id === planId) || sw.plans[0]
          : null;
      const base = plan ? plan.price : sw.price;
      const couponCode = orderMeta?.couponCode || lic?.couponCode;
      if (couponCode) {
        const coupon = await fetchCouponDocFresh(couponCode);
        const evalRes = evaluateCouponForSoftware(coupon, sw.id, base);
        if (evalRes.ok) {
          return { expectedAmount: evalRes.finalAmount, found: true, pricingSource: 'legacy' };
        }
      }
      if (base > 0) {
        return { expectedAmount: base, found: true, pricingSource: 'legacy' };
      }
    }
  }

  return { expectedAmount: storedAmount, found: true, pricingSource: 'legacy' };
}

async function isTrxIdAlreadyVerifiedElsewhere(
  trxId: string,
  currentOrderId?: string,
  currentLicenseKey?: string
): Promise<boolean> {
  const cleanTrx = trxId.toUpperCase().trim();
  if (!cleanTrx) return false;

  // Check in-memory verifiedKeys index first
  const state = loadSmsState();
  for (const [k, info] of Object.entries(state.verifiedKeys)) {
    if (info.trxId === cleanTrx && (!currentLicenseKey || k !== currentLicenseKey)) {
      return true;
    }
  }

  const token = await getFirebaseAdminAccessToken();
  if (!token) return false;
  const cfg = getFirebasePublicConfig();
  if (!cfg.projectId) return false;
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId
  )}/databases/${encodeURIComponent(cfg.databaseId)}/documents`;

  const queries = [
    { collectionId: 'orders', fieldPath: 'trxId' },
    { collectionId: 'licenses', fieldPath: 'trxId' },
    { collectionId: 'licenses', fieldPath: 'resubmittedTrxId' },
  ];

  for (const q of queries) {
    try {
      const resp = await fetch(`${baseUrl}:runQuery`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: q.collectionId }],
            where: {
              fieldFilter: {
                field: { fieldPath: q.fieldPath },
                op: 'EQUAL',
                value: { stringValue: cleanTrx },
              },
            },
            limit: 10,
          },
        }),
        signal: AbortSignal.timeout(3000),
      });
      if (!resp.ok) continue;
      const rows = (await resp.json()) as Array<{
        document?: { name?: string; fields?: Record<string, { stringValue?: string }> };
      }>;
      for (const row of rows) {
        const f = row.document?.fields;
        if (!f) continue;
        const st = f.status?.stringValue || '';
        const ordId = f.orderId?.stringValue || '';
        const licKey = f.licenseKey?.stringValue || '';
        const sameTarget =
          (Boolean(currentOrderId) && ordId === currentOrderId) ||
          (Boolean(currentLicenseKey) && licKey === currentLicenseKey);
        if (st === 'verified' && !sameTarget) {
          return true;
        }
      }
    } catch {
      // Ignore transient query failure
    }
  }
  return false;
}

async function markSmsMatchedInFirestore(
  receipt: StoredSmsReceipt,
  orderId: string,
  licenseKey: string
): Promise<boolean> {
  const token = await getFirebaseAdminAccessToken();
  if (!token) return false;
  const cfg = getFirebasePublicConfig();
  if (!cfg.projectId) return false;

  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId
  )}/databases/${encodeURIComponent(cfg.databaseId)}/documents`;
  const safeDocId = receipt.trxId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const nowIso = new Date().toISOString();

  try {
    const resp = await fetch(
      `${baseUrl}/smsTransactions/${encodeURIComponent(
        safeDocId
      )}?updateMask.fieldPaths=status&updateMask.fieldPaths=matchedOrderId&updateMask.fieldPaths=matchedLicenseKey&updateMask.fieldPaths=updatedAt`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fields: {
            status: { stringValue: 'matched' },
            matchedOrderId: { stringValue: orderId || '' },
            matchedLicenseKey: { stringValue: licenseKey || '' },
            updatedAt: { timestampValue: nowIso },
          },
        }),
        signal: AbortSignal.timeout(3500),
      }
    );
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      lastFirestoreSyncError = `Firestore smsTransactions match failed (${resp.status}): ${errText.slice(0, 140)}`;
      return false;
    }
    lastFirestoreSyncError = null;
    return true;
  } catch (err) {
    lastFirestoreSyncError = err instanceof Error ? err.message : 'Firestore match update error';
    return false;
  }
}

async function persistSmsAndVerifyViaServiceAccount(
  receipt: StoredSmsReceipt
): Promise<void> {
  const token = await getFirebaseAdminAccessToken();
  if (!token) return;
  const cfg = getFirebasePublicConfig();
  if (!cfg.projectId) return;

  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId
  )}/databases/${encodeURIComponent(cfg.databaseId)}/documents`;

  const nowIso = new Date().toISOString();
  const safeDocId = receipt.trxId.replace(/[^a-zA-Z0-9_-]/g, '_');

  // Preserve any existing Firestore record (never reset an already matched/ignored receipt!)
  const existingFs = await fetchSmsTransactionFromFirestore(receipt.trxId);
  if (existingFs) {
    receipt.status = existingFs.status;
    receipt.matchedOrderId = existingFs.matchedOrderId;
    receipt.matchedLicenseKey = existingFs.matchedLicenseKey;
    receipt.syncedToFirestore = true;
    lastFirestoreSyncError = null;
    return;
  }

  let matchedLicenseKey = receipt.matchedLicenseKey || '';
  let matchedOrderId = receipt.matchedOrderId || '';
  let smsStatus: 'unused' | 'matched' = receipt.status === 'matched' ? 'matched' : 'unused';

  try {
    // 1. Immediately save the incoming SMS receipt to Firestore BEFORE any matching so it survives Render restarts
    const upsertRes = await fetch(`${baseUrl}/smsTransactions/${encodeURIComponent(safeDocId)}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fields: {
          trxId: { stringValue: receipt.trxId },
          provider: { stringValue: receipt.provider },
          sender: { stringValue: receipt.sender },
          amount: { doubleValue: receipt.amount },
          senderPhone: { stringValue: receipt.senderPhone },
          rawMessage: { stringValue: receipt.rawMessage.slice(0, 1000) },
          receivedAtMs: { integerValue: String(Math.floor(receipt.receivedAtMs)) },
          matchedOrderId: { stringValue: matchedOrderId },
          matchedLicenseKey: { stringValue: matchedLicenseKey },
          status: { stringValue: smsStatus },
          createdAt: { timestampValue: nowIso },
          updatedAt: { timestampValue: nowIso },
        },
      }),
      signal: AbortSignal.timeout(4000),
    });

    if (!upsertRes.ok) {
      const errText = await upsertRes.text().catch(() => '');
      lastFirestoreSyncError = `Firestore SMS write failed (${upsertRes.status}): ${errText.slice(0, 140)}`;
      receipt.syncedToFirestore = false;
      return;
    }

    lastFirestoreSyncError = null;
    receipt.syncedToFirestore = true;

    // 2. Look for awaiting licenses (by primary trxId OR resubmittedTrxId)
    const candidateRows: Array<{
      name?: string;
      fields?: Record<string, { stringValue?: string; integerValue?: string; doubleValue?: number }>;
    }> = [];

    for (const fieldPath of ['trxId', 'resubmittedTrxId']) {
      const queryRes = await fetch(`${baseUrl}:runQuery`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'licenses' }],
            where: {
              fieldFilter: {
                field: { fieldPath },
                op: 'EQUAL',
                value: { stringValue: receipt.trxId },
              },
            },
            limit: 5,
          },
        }),
        signal: AbortSignal.timeout(3500),
      });

      if (queryRes.ok) {
        const rows = (await queryRes.json()) as Array<{
          document?: {
            name?: string;
            fields?: Record<
              string,
              { stringValue?: string; integerValue?: string; doubleValue?: number }
            >;
          };
        }>;
        for (const r of rows) {
          if (r.document) candidateRows.push(r.document);
        }
      }
    }

    for (const docItem of candidateRows) {
      const docFields = docItem.fields;
      if (!docFields) continue;

      const licAmount = Number(docFields.amount?.doubleValue ?? docFields.amount?.integerValue ?? 0);
      const licStatus = docFields.status?.stringValue || '';
      const licKey = docFields.licenseKey?.stringValue || docItem.name?.split('/').pop() || '';
      const ordId = docFields.orderId?.stringValue || '';

      if (!licKey || (licStatus !== 'provisional' && licStatus !== 'payment_required')) {
        continue;
      }

      const alreadyUsedElsewhere = await isTrxIdAlreadyVerifiedElsewhere(
        receipt.trxId,
        ordId,
        licKey
      );
      if (alreadyUsedElsewhere) {
        break;
      }

      const isResubmitted =
        (docFields.resubmittedTrxId?.stringValue || '').toUpperCase().trim() === receipt.trxId;
      let expectedProvider = isResubmitted
        ? docFields.resubmittedPaymentMethod?.stringValue || docFields.paymentMethod?.stringValue
        : docFields.paymentMethod?.stringValue;
      let expectedPhone = isResubmitted
        ? docFields.resubmittedPhone?.stringValue || docFields.senderPhone?.stringValue
        : docFields.senderPhone?.stringValue;
      let expectedAmount = licAmount;
      const licPricingSource = docFields.pricingSource?.stringValue;

      if ((!expectedProvider || !expectedPhone || licPricingSource !== 'server') && ordId) {
        const orderMeta = await fetchOrderPaymentMeta(ordId);
        if (orderMeta) {
          if (!expectedProvider) expectedProvider = orderMeta.paymentMethod;
          if (!expectedPhone) expectedPhone = orderMeta.senderPhone;
          if (orderMeta.pricingSource === 'server' || (orderMeta.amount > 0 && expectedAmount <= 0)) {
            expectedAmount = orderMeta.amount;
          }
        }
      }

      if (expectedAmount <= 0) {
        continue;
      }

      const check = evaluateSmsMatch({
        receipt,
        expectedProvider,
        expectedPhone,
        expectedAmount,
        targetOrderId: ordId,
        targetLicenseKey: licKey,
      });

      if (check.ok) {
        await promoteLicenseViaServiceAccount(licKey, ordId);
        await markSmsMatchedInFirestore(receipt, ordId, licKey);

        matchedLicenseKey = licKey;
        matchedOrderId = ordId;
        smsStatus = 'matched';
        break;
      }
    }

    // 3. If no awaiting new license matched, check pending renewal orders by trxId
    if (!matchedOrderId) {
      const renewalQueryRes = await fetch(`${baseUrl}:runQuery`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'orders' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'trxId' },
                op: 'EQUAL',
                value: { stringValue: receipt.trxId },
              },
            },
            limit: 5,
          },
        }),
        signal: AbortSignal.timeout(3500),
      });

      if (renewalQueryRes.ok) {
        const rows = (await renewalQueryRes.json()) as Array<{
          document?: {
            name?: string;
            fields?: Record<
              string,
              { stringValue?: string; integerValue?: string; doubleValue?: number; booleanValue?: boolean }
            >;
          };
        }>;
        for (const r of rows) {
          const f = r.document?.fields;
          if (!f) continue;
          const ordId = f.orderId?.stringValue || r.document?.name?.split('/').pop() || '';
          const licKey = (f.licenseKey?.stringValue || '').toUpperCase().trim();
          const ordType = f.orderType?.stringValue || '';
          const alreadyApplied = f.renewalApplied?.booleanValue === true;
          const ordStatus = f.status?.stringValue || '';
          const ordAmount = Number(f.amount?.doubleValue ?? f.amount?.integerValue ?? 0);

          if (
            !ordId ||
            !licKey ||
            ordType !== 'renewal' ||
            alreadyApplied ||
            ordStatus === 'revoked' ||
            ordAmount <= 0
          ) {
            continue;
          }

          const alreadyUsedElsewhere = await isTrxIdAlreadyVerifiedElsewhere(
            receipt.trxId,
            ordId,
            licKey
          );
          if (alreadyUsedElsewhere) {
            break;
          }

          const check = evaluateSmsMatch({
            receipt,
            expectedProvider: f.paymentMethod?.stringValue?.trim().toLowerCase(),
            expectedPhone: f.senderPhone?.stringValue?.trim(),
            expectedAmount: ordAmount,
            targetOrderId: ordId,
            targetLicenseKey: licKey,
          });

          if (check.ok) {
            const applied = await applyRenewalOrderAtomically(ordId, licKey);
            if (applied.applied) {
              await markSmsMatchedInFirestore(receipt, ordId, licKey);
              matchedLicenseKey = licKey;
              matchedOrderId = ordId;
              smsStatus = 'matched';
              break;
            }
          }
        }
      }
    }

    receipt.matchedLicenseKey = matchedLicenseKey || undefined;
    receipt.matchedOrderId = matchedOrderId || undefined;
    receipt.status = smsStatus;
  } catch (err) {
    lastFirestoreSyncError = err instanceof Error ? err.message : 'Firestore SMS persistence failed';
  }
}

async function promoteLicenseViaServiceAccount(licenseKey: string, orderId: string) {
  const token = await getFirebaseAdminAccessToken();
  if (!token) return;
  const cfg = getFirebasePublicConfig();
  if (!cfg.projectId) return;
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId
  )}/databases/${encodeURIComponent(cfg.databaseId)}/documents`;
  const nowIso = new Date().toISOString();

  await fetch(
    `${baseUrl}/licenses/${encodeURIComponent(licenseKey)}?updateMask.fieldPaths=status&updateMask.fieldPaths=updatedAt`,
    {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: { status: { stringValue: 'verified' }, updatedAt: { timestampValue: nowIso } },
      }),
    }
  ).catch(() => {});

  if (orderId) {
    await fetch(
      `${baseUrl}/orders/${encodeURIComponent(orderId)}?updateMask.fieldPaths=status&updateMask.fieldPaths=updatedAt`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fields: { status: { stringValue: 'verified' }, updatedAt: { timestampValue: nowIso } },
        }),
      }
    ).catch(() => {});
  }

  invalidateLicenseCache(licenseKey);
}

// Atomically & idempotently extends an existing license key using a verified renewal order.
async function applyRenewalOrderAtomically(
  orderId: string,
  licenseKey: string
): Promise<{ applied: boolean; nextExpiresAtMs: number; previousExpiresAtMs: number }> {
  const token = await getFirebaseAdminAccessToken();
  if (!token) return { applied: false, nextExpiresAtMs: 0, previousExpiresAtMs: 0 };
  const cfg = getFirebasePublicConfig();
  if (!cfg.projectId) return { applied: false, nextExpiresAtMs: 0, previousExpiresAtMs: 0 };

  const orderMeta = await fetchOrderPaymentMeta(orderId);
  if (!orderMeta || orderMeta.orderType !== 'renewal' || orderMeta.renewalApplied) {
    return { applied: false, nextExpiresAtMs: 0, previousExpiresAtMs: orderMeta?.expiresAtMs || 0 };
  }

  const lic = await fetchLicenseDoc(licenseKey, { bypassCache: true });
  if (!lic || lic.status === 'revoked') {
    return { applied: false, nextExpiresAtMs: 0, previousExpiresAtMs: lic?.expiresAtMs || 0 };
  }

  const nowMs = Date.now();
  const durationDays =
    typeof orderMeta.durationDays === 'number' && orderMeta.durationDays >= 0
      ? Math.floor(orderMeta.durationDays)
      : 365;
  const previousExpiresAtMs = Number(lic.expiresAtMs || 0);
  const nextExpiresAtMs =
    durationDays === 0
      ? 0
      : Math.floor((previousExpiresAtMs > nowMs ? previousExpiresAtMs : nowMs) + durationDays * 86400 * 1000);

  const docRoot = `projects/${cfg.projectId}/databases/${cfg.databaseId}/documents`;
  const baseUrl = `https://firestore.googleapis.com/v1/${docRoot}`;

  const orderWrite: Record<string, unknown> = {
    update: {
      name: `${docRoot}/orders/${orderId}`,
      fields: {
        status: { stringValue: 'verified' },
        renewalApplied: { booleanValue: true },
        previousExpiresAtMs: { integerValue: String(previousExpiresAtMs) },
        expiresAtMs: { integerValue: String(nextExpiresAtMs) },
      },
    },
    updateMask: {
      fieldPaths: ['status', 'renewalApplied', 'previousExpiresAtMs', 'expiresAtMs'],
    },
    updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
  };
  if (orderMeta.updateTime) {
    orderWrite.currentDocument = { updateTime: orderMeta.updateTime };
  }

  const licenseFields: Record<string, FirestoreRestValue> = {
    status: { stringValue: 'verified' },
    expiresAtMs: { integerValue: String(nextExpiresAtMs) },
    durationDays: { integerValue: String(durationDays) },
  };
  const licenseMaskPaths = ['status', 'expiresAtMs', 'durationDays'];
  if (orderMeta.planId) {
    licenseFields.planId = { stringValue: orderMeta.planId };
    licenseMaskPaths.push('planId');
  }
  if (orderMeta.planName) {
    licenseFields.planName = { stringValue: orderMeta.planName };
    licenseMaskPaths.push('planName');
  }

  const licenseWrite: Record<string, unknown> = {
    update: {
      name: `${docRoot}/licenses/${licenseKey}`,
      fields: licenseFields,
    },
    updateMask: { fieldPaths: licenseMaskPaths },
    updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
  };

  try {
    const commitResp = await fetch(`${baseUrl}:commit`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ writes: [orderWrite, licenseWrite] }),
      signal: AbortSignal.timeout(5000),
    });
    if (!commitResp.ok) {
      return { applied: false, nextExpiresAtMs: 0, previousExpiresAtMs };
    }
    invalidateLicenseCache(licenseKey);
    return { applied: true, nextExpiresAtMs, previousExpiresAtMs };
  } catch {
    return { applied: false, nextExpiresAtMs: 0, previousExpiresAtMs };
  }
}

function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  const PORT = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  const healthLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
  });

  const publicApiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many requests. Please slow down and try again shortly.' },
  });

  // Stricter rate limit for customer checkout & TrxID match routes to curb spam/abuse
  const paymentActionLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 12,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      error: 'too_many_requests',
      message: 'Too many payment attempts. Please wait a minute and try again.',
    },
  });

  const adminApiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many admin API requests. Please wait a minute before retrying.' },
  });

  const pageLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (req) =>
      /\.(js|mjs|css|png|jpg|jpeg|gif|webp|svg|ico|woff2?|map|json)$/i.test(req.path) ||
      req.path.startsWith('/@') ||
      req.path.startsWith('/src/') ||
      req.path.startsWith('/node_modules/'),
    message: 'Too many requests. Please try again in a minute.',
  });

  // Render Free Tier Keep-Alive & Health Check Endpoint
  app.get('/api/health', healthLimiter, (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'toolpotro',
      timestamp: new Date().toISOString(),
    });
  });

  // -------------------------------------------------------------------------
  // Automated bKash / Nagad SMS Webhook & License Verification Endpoints
  // -------------------------------------------------------------------------
  app.get('/api/payments/webhook-status', adminApiLimiter, requireAdminMiddleware, (_req, res) => {
    const state = loadSmsState();
    const unsyncedCount = Object.values(state.receipts).filter((r) => !r.syncedToFirestore).length;
    res.json({
      webhookSecretConfigured: Boolean(process.env.SMS_WEBHOOK_SECRET?.trim()),
      firebaseAdminConfigured: Boolean(parseServiceAccountCreds()),
      lastFirestoreSyncError,
      bufferedReceiptsCount: Object.keys(state.receipts).length,
      unsyncedCount,
    });
  });

  app.post(
    '/api/payments/sms-webhook',
    publicApiLimiter,
    express.json({ limit: '16kb' }),
    async (req, res) => {
      const configuredSecret = process.env.SMS_WEBHOOK_SECRET?.trim() || '';
      if (!configuredSecret) {
        return res.status(503).json({
          error: 'SMS_WEBHOOK_SECRET is not configured on the server environment.',
        });
      }

      const incomingSecret = String(req.headers['x-webhook-secret'] || '').trim();
      if (!incomingSecret || !timingSafeEqualString(incomingSecret, configuredSecret)) {
        return res.status(403).json({ error: 'Invalid X-Webhook-Secret' });
      }

      if (req.body?.isTest === true) {
        return res.status(200).json({
          ok: true,
          test: true,
          message: 'Toolpotro PaySync webhook connected successfully.',
          timestamp: new Date().toISOString(),
        });
      }

      const providerRaw = String(req.body?.provider || '').trim().toLowerCase();
      const provider: 'bkash' | 'nagad' | null =
        providerRaw === 'bkash' ? 'bkash' : providerRaw === 'nagad' ? 'nagad' : null;
      const trxId = String(req.body?.trxId || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '');
      const amount = Number(req.body?.amount);

      if (!provider || !trxId || trxId.length < 4 || !Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({ error: 'Invalid SMS transaction payload' });
      }

      return withTrxLock(trxId, async () => {
        const state = loadSmsState();
        const existingReceipt = state.receipts[trxId];
        if (existingReceipt) {
          if (!existingReceipt.syncedToFirestore) {
            await persistSmsAndVerifyViaServiceAccount(existingReceipt);
            saveSmsState(state);
          }
          return res.status(200).json({
            ok: true,
            duplicate: true,
            trxId,
            status: existingReceipt.status,
            savedToFirebase: Boolean(existingReceipt.syncedToFirestore),
          });
        }

        // Also check Firestore directly in case Render restarted and cleared /tmp
        const existingFs = await fetchSmsTransactionFromFirestore(trxId);
        if (existingFs) {
          state.receipts[trxId] = existingFs;
          saveSmsState(state);
          return res.status(200).json({
            ok: true,
            duplicate: true,
            trxId,
            status: existingFs.status,
            savedToFirebase: true,
          });
        }

        const receipt: StoredSmsReceipt = {
          trxId,
          provider,
          sender: String(req.body?.sender || provider).slice(0, 40),
          amount,
          senderPhone: String(req.body?.senderPhone || '').trim().slice(0, 40),
          rawMessage: String(req.body?.rawMessage || '').slice(0, 1000),
          receivedAtMs: Number(req.body?.receivedAt) || Date.now(),
          status: 'unused',
          syncedToFirestore: false,
        };

        await persistSmsAndVerifyViaServiceAccount(receipt);
        state.receipts[trxId] = receipt;
        saveSmsState(state);

        return res.status(200).json({
          ok: true,
          trxId: receipt.trxId,
          status: receipt.status,
          savedToFirebase: Boolean(receipt.syncedToFirestore),
        });
      });
    }
  );

  // Admin-only endpoint to fetch buffered SMS receipts & verified keys for Firestore sync
  app.get('/api/payments/sms-queue', adminApiLimiter, requireAdminMiddleware, (_req, res) => {
    const state = loadSmsState();
    res.json({
      receipts: Object.values(state.receipts).sort((a, b) => b.receivedAtMs - a.receivedAtMs),
      verifiedKeys: state.verifiedKeys,
    });
  });

  app.post(
    '/api/payments/sms-queue/ack',
    adminApiLimiter,
    requireAdminMiddleware,
    express.json({ limit: '64kb' }),
    (req, res) => {
      const trxIds = Array.isArray(req.body?.trxIds) ? req.body.trxIds : [];
      const state = loadSmsState();
      let updated = 0;
      for (const rawId of trxIds) {
        const id = String(rawId || '').trim().toUpperCase();
        if (state.receipts[id]) {
          state.receipts[id].syncedToFirestore = true;
          updated += 1;
        }
      }
      saveSmsState(state);
      res.json({ ok: true, updated });
    }
  );

  // -------------------------------------------------------------------------
  // Owner-Only Moderator Management APIs (Password-Only Accounts)
  // -------------------------------------------------------------------------
  app.post(
    '/api/admin/moderators',
    adminApiLimiter,
    requireOwnerMiddleware,
    express.json({ limit: '16kb' }),
    async (req, res) => {
      const staffAuth = (
        req as express.Request & { staffAuth?: { role: string; uid: string; email: string } }
      ).staffAuth;
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');
      const displayName = String(req.body?.displayName || '').trim().slice(0, 80);

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
      }
      if (OWNER_EMAILS.includes(email)) {
        return res.status(400).json({ error: 'This email is already a full Owner account.' });
      }
      if (password.length < 6 || password.length > 128) {
        return res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      }

      const cfg = getFirebasePublicConfig();
      const authToken = await getFirebaseAuthAdminAccessToken();
      if (!cfg.projectId || !authToken) {
        return res.status(503).json({
          error:
            'Server Firebase credentials (FIREBASE_SERVICE_ACCOUNT_JSON) are required to create moderator accounts.',
        });
      }

      try {
        const baseAuthUrl = `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(
          cfg.projectId
        )}/accounts`;
        let uid = '';

        const createResp = await fetch(baseAuthUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${authToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email,
            password,
            ...(displayName ? { displayName } : {}),
            emailVerified: true,
            disabled: false,
          }),
          signal: AbortSignal.timeout(7000),
        });

        if (createResp.ok) {
          const created = (await createResp.json()) as { localId?: string };
          uid = String(created.localId || '');
        } else {
          const errText = await createResp.text();
          if (errText.includes('EMAIL_EXISTS')) {
            // Existing Firebase Auth user: update password & re-enable, then attach moderator role
            const lookupResp = await fetch(`${baseAuthUrl}:lookup`, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${authToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ email: [email] }),
              signal: AbortSignal.timeout(5000),
            });
            if (!lookupResp.ok) {
              return res.status(500).json({ error: 'Could not look up existing account.' });
            }
            const lookupData = (await lookupResp.json()) as {
              users?: Array<{ localId?: string }>;
            };
            uid = String(lookupData.users?.[0]?.localId || '');
            if (!uid) {
              return res.status(500).json({ error: 'Existing account UID not found.' });
            }
            const updResp = await fetch(`${baseAuthUrl}:update`, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${authToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                localId: uid,
                password,
                ...(displayName ? { displayName } : {}),
                emailVerified: true,
                disableUser: false,
              }),
              signal: AbortSignal.timeout(5000),
            });
            if (!updResp.ok) {
              return res.status(500).json({ error: 'Failed to update existing account password.' });
            }
          } else {
            return res.status(400).json({
              error: errText.slice(0, 240) || 'Failed to create Firebase Auth moderator account.',
            });
          }
        }

        if (!uid) {
          return res.status(500).json({ error: 'Moderator account UID missing.' });
        }

        const nowIso = new Date().toISOString();
        const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
          cfg.projectId
        )}/databases/${encodeURIComponent(cfg.databaseId)}/documents/admins/${encodeURIComponent(
          uid
        )}`;
        const fsResp = await fetch(docUrl, {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${authToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            fields: {
              email: { stringValue: email },
              ...(displayName ? { displayName: { stringValue: displayName } } : {}),
              role: { stringValue: 'moderator' },
              active: { booleanValue: true },
              createdBy: { stringValue: staffAuth?.email || OWNER_EMAILS[0] },
              createdAt: { timestampValue: nowIso },
              updatedAt: { timestampValue: nowIso },
            },
          }),
          signal: AbortSignal.timeout(5000),
        });
        if (!fsResp.ok) {
          return res.status(500).json({ error: 'Auth account created, but Firestore role write failed.' });
        }

        return res.json({ ok: true, uid, email, displayName, active: true });
      } catch (err) {
        return res.status(500).json({
          error: err instanceof Error ? err.message : 'Unexpected server error creating moderator.',
        });
      }
    }
  );

  app.patch(
    '/api/admin/moderators/:uid',
    adminApiLimiter,
    requireOwnerMiddleware,
    express.json({ limit: '16kb' }),
    async (req, res) => {
      const uid = String(req.params.uid || '').trim();
      if (!uid || !/^[a-zA-Z0-9_-]{4,128}$/.test(uid)) {
        return res.status(400).json({ error: 'Invalid moderator UID.' });
      }
      const nextActive = typeof req.body?.active === 'boolean' ? req.body.active : undefined;
      const newPassword =
        typeof req.body?.password === 'string' && req.body.password.length > 0
          ? req.body.password
          : undefined;
      if (newPassword !== undefined && (newPassword.length < 6 || newPassword.length > 128)) {
        return res.status(400).json({ error: 'New password must be 6–128 characters.' });
      }

      const cfg = getFirebasePublicConfig();
      const authToken = await getFirebaseAuthAdminAccessToken();
      if (!cfg.projectId || !authToken) {
        return res.status(503).json({
          error: 'Server Firebase credentials (FIREBASE_SERVICE_ACCOUNT_JSON) are not configured.',
        });
      }

      try {
        // Prevent modifying any Owner account
        const existingMod = await fetchModeratorDocViaServiceAccount(uid);
        if (!existingMod || OWNER_EMAILS.includes(existingMod.email)) {
          return res.status(404).json({ error: 'Moderator record not found.' });
        }

        if (nextActive !== undefined || newPassword !== undefined) {
          const authUpdResp = await fetch(
            `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(
              cfg.projectId
            )}/accounts:update`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${authToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                localId: uid,
                ...(nextActive !== undefined ? { disableUser: !nextActive } : {}),
                ...(newPassword !== undefined ? { password: newPassword } : {}),
              }),
              signal: AbortSignal.timeout(5000),
            }
          );
          if (!authUpdResp.ok) {
            return res.status(500).json({ error: 'Failed to update moderator login status/password.' });
          }
        }

        if (nextActive !== undefined) {
          const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
            cfg.projectId
          )}/databases/${encodeURIComponent(cfg.databaseId)}/documents/admins/${encodeURIComponent(
            uid
          )}?updateMask.fieldPaths=active&updateMask.fieldPaths=updatedAt`;
          await fetch(docUrl, {
            method: 'PATCH',
            headers: {
              Authorization: `Bearer ${authToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              fields: {
                active: { booleanValue: nextActive },
                updatedAt: { timestampValue: new Date().toISOString() },
              },
            }),
            signal: AbortSignal.timeout(5000),
          });
        }

        return res.json({ ok: true, uid, active: nextActive ?? existingMod.active });
      } catch (err) {
        return res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to update moderator.',
        });
      }
    }
  );

  app.delete(
    '/api/admin/moderators/:uid',
    adminApiLimiter,
    requireOwnerMiddleware,
    async (req, res) => {
      const uid = String(req.params.uid || '').trim();
      if (!uid || !/^[a-zA-Z0-9_-]{4,128}$/.test(uid)) {
        return res.status(400).json({ error: 'Invalid moderator UID.' });
      }
      const cfg = getFirebasePublicConfig();
      const authToken = await getFirebaseAuthAdminAccessToken();
      if (!cfg.projectId || !authToken) {
        return res.status(503).json({
          error: 'Server Firebase credentials (FIREBASE_SERVICE_ACCOUNT_JSON) are not configured.',
        });
      }

      try {
        const existingMod = await fetchModeratorDocViaServiceAccount(uid);
        if (existingMod && OWNER_EMAILS.includes(existingMod.email)) {
          return res.status(403).json({ error: 'Owner accounts cannot be removed.' });
        }

        // Disable & delete from Firebase Auth (non-fatal if already gone)
        await fetch(
          `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(
            cfg.projectId
          )}/accounts:delete`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${authToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ localId: uid }),
            signal: AbortSignal.timeout(5000),
          }
        ).catch(() => {});

        const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
          cfg.projectId
        )}/databases/${encodeURIComponent(cfg.databaseId)}/documents/admins/${encodeURIComponent(
          uid
        )}`;
        await fetch(docUrl, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${authToken}` },
          signal: AbortSignal.timeout(5000),
        });

        return res.json({ ok: true, uid });
      } catch (err) {
        return res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to remove moderator.',
        });
      }
    }
  );

  // Authoritative Server-Side Order Creation (verifies software price, plan, coupon, and TrxID before saving permanently to Firestore)
  app.post(
    '/api/payments/create-order',
    paymentActionLimiter,
    express.json({ limit: '16kb' }),
    async (req, res) => {
      const softwareId = String(req.body?.softwareId || '').trim();
      const requestedPlanId = String(req.body?.planId || '').trim().slice(0, 80);
      const rawCouponCode = String(req.body?.couponCode || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '');
      const paymentMethodRaw = String(req.body?.paymentMethod || '').trim().toLowerCase();
      const paymentMethod: 'bkash' | 'nagad' | null =
        paymentMethodRaw === 'bkash' ? 'bkash' : paymentMethodRaw === 'nagad' ? 'nagad' : null;
      const customerName = String(req.body?.customerName || '').trim().slice(0, 100);
      const customerEmail = String(req.body?.customerEmail || '').trim().slice(0, 200);
      const senderPhone = String(req.body?.senderPhone || '').trim().slice(0, 30);
      const cleanTrx = String(req.body?.trxId || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '')
        .slice(0, 60);

      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(softwareId)) {
        return res.status(400).json({ error: 'invalid_software', message: 'Invalid software ID.' });
      }
      if (!paymentMethod) {
        return res.status(400).json({
          error: 'invalid_payment_method',
          message: 'Please choose bKash or Nagad.',
        });
      }
      if (customerName.length < 1 || customerEmail.length < 3 || !customerEmail.includes('@')) {
        return res.status(400).json({
          error: 'invalid_customer',
          message: 'Please enter a valid Name and Email / Gmail address.',
        });
      }
      if (senderPhone.length < 4 || normalizeBdPhone(senderPhone).length < 6) {
        return res.status(400).json({
          error: 'invalid_phone',
          message: 'Please enter a valid sender bKash or Nagad phone number.',
        });
      }
      if (cleanTrx.length < 4) {
        return res.status(400).json({
          error: 'invalid_trx',
          message: 'Please enter a valid Transaction ID (TrxID).',
        });
      }

      const token = await getFirebaseAdminAccessToken();
      if (!token) {
        return res.status(503).json({
          error: 'server_checkout_unavailable',
          message:
            'Secure checkout server credentials (FIREBASE_SERVICE_ACCOUNT_JSON) are not configured on the server.',
        });
      }

      const cfg = getFirebasePublicConfig();
      if (!cfg.projectId) {
        return res.status(503).json({
          error: 'server_checkout_unavailable',
          message: 'Firebase project configuration is missing.',
        });
      }

      const sw = await fetchSoftwareDocFresh(softwareId);
      if (!sw || sw.status !== 'active') {
        return res.status(404).json({
          error: 'software_not_found',
          message: 'This software is unavailable or no longer active.',
        });
      }
      if (sw.pricingMode === 'free') {
        return res.status(400).json({
          error: 'software_is_free',
          message: 'This software is free to download and does not require payment.',
        });
      }

      let planId = 'standard';
      let planName = 'Standard License';
      let durationDays = 365;
      let originalAmount = sw.price;

      if (sw.plans.length > 0) {
        const matchedPlan = requestedPlanId
          ? sw.plans.find((p) => p.id === requestedPlanId)
          : sw.plans[0];
        if (!matchedPlan) {
          return res.status(400).json({
            error: 'invalid_plan',
            message: 'The selected package plan is no longer available. Please refresh the page.',
          });
        }
        planId = matchedPlan.id;
        planName = matchedPlan.name;
        durationDays = matchedPlan.durationDays;
        originalAmount = matchedPlan.price;
      }

      originalAmount = roundMoney2(originalAmount);
      if (originalAmount <= 0) {
        return res.status(400).json({
          error: 'software_is_free',
          message: 'This plan has no charge and does not require payment.',
        });
      }

      let appliedCoupon: FirestoreCouponDoc | null = null;
      let discountAmount = 0;
      let finalAmount = originalAmount;

      if (rawCouponCode) {
        const couponDoc = await fetchCouponDocFresh(rawCouponCode);
        const evalRes = evaluateCouponForSoftware(couponDoc, sw.id, originalAmount);
        if (!evalRes.ok) {
          return res.status(400).json({
            error: evalRes.code,
            message: evalRes.message,
          });
        }
        appliedCoupon = couponDoc;
        discountAmount = evalRes.discountAmount;
        finalAmount = evalRes.finalAmount;

        if (finalAmount <= 0) {
          return res.status(400).json({
            error: 'coupon_makes_free',
            message: 'This coupon covers the full price. No payment transaction is required.',
          });
        }
      }

      const defaultGraceHours =
        sw.gracePeriodHours !== undefined ? sw.gracePeriodHours : await fetchDefaultGraceHoursCached();

      return withTrxLock(cleanTrx, async () => {
        // Guard: ensure this TrxID was never already verified on any other order/license
        const usedElsewhere = await isTrxIdAlreadyVerifiedElsewhere(cleanTrx);
        if (usedElsewhere) {
          return res.status(409).json({
            error: 'trx_already_used',
            message: 'This Transaction ID (TrxID) has already been used for another order.',
          });
        }

        const state = loadSmsState();
        const fsSmsMeta = await fetchSmsTransactionDocWithMeta(cleanTrx);
        const smsReceipt = fsSmsMeta?.receipt || state.receipts[cleanTrx];
        if (fsSmsMeta?.receipt) {
          state.receipts[cleanTrx] = fsSmsMeta.receipt;
        }

        let effectiveStatus: 'verified' | 'provisional' = 'provisional';
        let mismatchReason: string | undefined;
        let canAtomicallyMarkSmsMatched = false;

        if (smsReceipt) {
          if (smsReceipt.status === 'matched' || smsReceipt.status === 'ignored') {
            return res.status(409).json({
              error: 'trx_already_used',
              message: 'This Transaction ID (TrxID) has already been used or marked unavailable.',
            });
          }

          const check = evaluateSmsMatch({
            receipt: smsReceipt,
            expectedProvider: paymentMethod,
            expectedPhone: senderPhone,
            expectedAmount: finalAmount,
          });

          if (check.ok) {
            effectiveStatus = 'verified';
            canAtomicallyMarkSmsMatched = Boolean(fsSmsMeta?.updateTime);
          } else if (check.reason === 'already_used') {
            return res.status(409).json({
              error: 'trx_already_used',
              message: 'This Transaction ID (TrxID) has already been used for another order.',
            });
          } else if (check.reason === 'insufficient_amount') {
            const sym = sw.currency === 'BDT' ? '৳' : '$';
            mismatchReason = `Received amount (${sym}${smsReceipt.amount}) is less than required (${sym}${finalAmount}).`;
          } else if (check.reason === 'provider_mismatch') {
            mismatchReason = `Payment method mismatch: SMS is from ${smsReceipt.provider.toUpperCase()}, but ${paymentMethod.toUpperCase()} was selected.`;
          } else if (check.reason === 'phone_mismatch') {
            mismatchReason = 'Sender phone number does not match the received payment SMS.';
          }
        }

        const nowMs = Date.now();
        const orderId = generateSecureOrderId(nowMs);
        const licenseKey = generateSecureLicenseKey();
        const graceUntilMs = Math.floor(nowMs + defaultGraceHours * 3600 * 1000);
        const expiresAtMs = durationDays > 0 ? Math.floor(nowMs + durationDays * 86400 * 1000) : 0;

        const docRoot = `projects/${cfg.projectId}/databases/${cfg.databaseId}/documents`;
        const baseUrl = `https://firestore.googleapis.com/v1/${docRoot}`;

        const orderFields: Record<string, FirestoreRestValue> = {
          orderId: { stringValue: orderId },
          softwareId: { stringValue: sw.id },
          softwareName: { stringValue: sw.name },
          planId: { stringValue: planId },
          planName: { stringValue: planName },
          durationDays: { integerValue: String(durationDays) },
          currency: { stringValue: sw.currency },
          amount: { doubleValue: finalAmount },
          originalAmount: { doubleValue: originalAmount },
          discountAmount: { doubleValue: discountAmount },
          pricingSource: { stringValue: 'server' },
          paymentMethod: { stringValue: paymentMethod },
          customerName: { stringValue: customerName },
          customerEmail: { stringValue: customerEmail },
          senderPhone: { stringValue: senderPhone },
          trxId: { stringValue: cleanTrx },
          licenseKey: { stringValue: licenseKey },
          status: { stringValue: effectiveStatus },
          graceUntilMs: { integerValue: String(graceUntilMs) },
          expiresAtMs: { integerValue: String(expiresAtMs) },
        };
        if (appliedCoupon) {
          orderFields.couponCode = { stringValue: appliedCoupon.code };
        }

        const licenseFields: Record<string, FirestoreRestValue> = {
          licenseKey: { stringValue: licenseKey },
          orderId: { stringValue: orderId },
          softwareId: { stringValue: sw.id },
          softwareName: { stringValue: sw.name },
          planId: { stringValue: planId },
          planName: { stringValue: planName },
          durationDays: { integerValue: String(durationDays) },
          currency: { stringValue: sw.currency },
          amount: { doubleValue: finalAmount },
          originalAmount: { doubleValue: originalAmount },
          discountAmount: { doubleValue: discountAmount },
          pricingSource: { stringValue: 'server' },
          paymentMethod: { stringValue: paymentMethod },
          senderPhone: { stringValue: senderPhone },
          trxId: { stringValue: cleanTrx },
          status: { stringValue: effectiveStatus },
          graceUntilMs: { integerValue: String(graceUntilMs) },
          expiresAtMs: { integerValue: String(expiresAtMs) },
          maxDevices: { integerValue: String(sw.maxDevices) },
          boundDevices: { arrayValue: {} },
          maxTransfersPerMonth: { integerValue: String(sw.maxTransfersPerMonth) },
          transferCount: { integerValue: '0' },
          transferWindowStartMs: { integerValue: String(nowMs) },
        };
        if (appliedCoupon) {
          licenseFields.couponCode = { stringValue: appliedCoupon.code };
        }

        const writes: Array<Record<string, unknown>> = [
          {
            update: { name: `${docRoot}/orders/${orderId}`, fields: orderFields },
            currentDocument: { exists: false },
            updateTransforms: [
              { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
              { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
            ],
          },
          {
            update: { name: `${docRoot}/licenses/${licenseKey}`, fields: licenseFields },
            currentDocument: { exists: false },
            updateTransforms: [
              { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
              { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
            ],
          },
        ];

        if (sw.pricingMode === 'paid_download') {
          const eventId = `evt_${nowMs}_${crypto.randomBytes(3).toString('hex')}`;
          const eventFields: Record<string, FirestoreRestValue> = {
            softwareId: { stringValue: sw.id },
            softwareName: { stringValue: sw.name },
            platform: { stringValue: sw.platform },
            finalPrice: { doubleValue: finalAmount },
          };
          if (appliedCoupon) {
            eventFields.couponCode = { stringValue: appliedCoupon.code };
          }
          writes.push(
            {
              transform: {
                document: `${docRoot}/software/${sw.id}`,
                fieldTransforms: [
                  { fieldPath: 'downloadsCount', increment: { integerValue: '1' } },
                  { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
                ],
              },
            },
            {
              update: { name: `${docRoot}/downloadEvents/${eventId}`, fields: eventFields },
              currentDocument: { exists: false },
              updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
            }
          );
        }

        if (appliedCoupon && appliedCoupon.updateTime) {
          writes.push({
            update: {
              name: `${docRoot}/coupons/${appliedCoupon.code}`,
              fields: {
                usedCount: { integerValue: String(appliedCoupon.usedCount + 1) },
              },
            },
            updateMask: { fieldPaths: ['usedCount'] },
            currentDocument: { updateTime: appliedCoupon.updateTime },
            updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
          });
        }

        if (effectiveStatus === 'verified' && canAtomicallyMarkSmsMatched && fsSmsMeta?.updateTime) {
          const safeSmsId = cleanTrx.replace(/[^a-zA-Z0-9_-]/g, '_');
          writes.push({
            update: {
              name: `${docRoot}/smsTransactions/${safeSmsId}`,
              fields: {
                status: { stringValue: 'matched' },
                matchedOrderId: { stringValue: orderId },
                matchedLicenseKey: { stringValue: licenseKey },
              },
            },
            updateMask: { fieldPaths: ['status', 'matchedOrderId', 'matchedLicenseKey'] },
            currentDocument: { updateTime: fsSmsMeta.updateTime },
            updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
          });
        }

        const commitResp = await fetch(`${baseUrl}:commit`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ writes }),
          signal: AbortSignal.timeout(5000),
        });

        if (!commitResp.ok) {
          const errText = await commitResp.text().catch(() => '');
          if (commitResp.status === 409 || errText.includes('FAILED_PRECONDITION') || errText.includes('ABORTED')) {
            return res.status(409).json({
              error: 'concurrent_conflict',
              message:
                'This coupon or transaction was just updated by another request. Please try again.',
            });
          }
          lastFirestoreSyncError = `Checkout commit failed (${commitResp.status}): ${errText.slice(0, 140)}`;
          return res.status(502).json({
            error: 'checkout_commit_failed',
            message: 'Could not save your order right now. Please try again in a moment.',
          });
        }

        // Update local memory cache only after permanent Firestore commit succeeded
        if (effectiveStatus === 'verified' && smsReceipt) {
          smsReceipt.status = 'matched';
          smsReceipt.matchedOrderId = orderId;
          smsReceipt.matchedLicenseKey = licenseKey;
          if (!canAtomicallyMarkSmsMatched) {
            const syncedMatch = await markSmsMatchedInFirestore(smsReceipt, orderId, licenseKey);
            smsReceipt.syncedToFirestore = syncedMatch;
          } else {
            smsReceipt.syncedToFirestore = true;
          }
          state.receipts[cleanTrx] = smsReceipt;
          state.verifiedKeys[licenseKey] = {
            trxId: cleanTrx,
            amount: smsReceipt.amount,
            matchedAtMs: nowMs,
          };
          saveSmsState(state);
        }

        return res.status(201).json({
          ok: true,
          orderId,
          licenseKey,
          status: effectiveStatus,
          mismatchReason,
          planName,
          originalAmount,
          discountAmount,
          amount: finalAmount,
          couponCode: appliedCoupon?.code || undefined,
          currency: sw.currency,
          graceUntilMs,
          expiresAtMs,
        });
      });
    }
  );

  // Authoritative Server-Side License Renewal:
  // Extends the SAME license key without changing bound devices or key code.
  // Security: NEVER extends expiresAtMs until a matching bKash/Nagad SMS is verified (or Admin approves).
  app.post(
    '/api/payments/renew-license',
    paymentActionLimiter,
    express.json({ limit: '16kb' }),
    async (req, res) => {
      const rawKey = String(req.body?.licenseKey || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, '');
      const requestedPlanId = String(req.body?.planId || '').trim().slice(0, 80);
      const rawCouponCode = String(req.body?.couponCode || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '');
      const paymentMethodRaw = String(req.body?.paymentMethod || '').trim().toLowerCase();
      const paymentMethod: 'bkash' | 'nagad' | null =
        paymentMethodRaw === 'bkash' ? 'bkash' : paymentMethodRaw === 'nagad' ? 'nagad' : null;
      const senderPhone = String(req.body?.senderPhone || '').trim().slice(0, 30);
      const cleanTrx = String(req.body?.trxId || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '')
        .slice(0, 60);

      if (!rawKey || !/^[A-Z0-9-]{8,64}$/.test(rawKey)) {
        return res.status(400).json({ error: 'invalid_key', message: 'Invalid license key format.' });
      }
      if (!paymentMethod) {
        return res.status(400).json({
          error: 'invalid_payment_method',
          message: 'Please choose bKash or Nagad.',
        });
      }
      if (senderPhone.length < 4 || normalizeBdPhone(senderPhone).length < 6) {
        return res.status(400).json({
          error: 'invalid_phone',
          message: 'Please enter a valid sender bKash or Nagad phone number.',
        });
      }
      if (cleanTrx.length < 4) {
        return res.status(400).json({
          error: 'invalid_trx',
          message: 'Please enter a valid Transaction ID (TrxID).',
        });
      }

      const token = await getFirebaseAdminAccessToken();
      if (!token) {
        return res.status(503).json({
          error: 'server_checkout_unavailable',
          message:
            'Secure checkout server credentials (FIREBASE_SERVICE_ACCOUNT_JSON) are not configured on the server.',
        });
      }
      const cfg = getFirebasePublicConfig();
      if (!cfg.projectId) {
        return res.status(503).json({
          error: 'server_checkout_unavailable',
          message: 'Firebase project configuration is missing.',
        });
      }

      const lic = await fetchLicenseDoc(rawKey, { bypassCache: true });
      if (!lic) {
        return res.status(404).json({ error: 'not_found', message: 'License key not found.' });
      }
      if (lic.status === 'revoked') {
        return res.status(403).json({
          error: 'license_revoked',
          message: 'This license key has been revoked and cannot be renewed.',
        });
      }
      if (lic.expiresAtMs === 0) {
        return res.status(400).json({
          error: 'already_lifetime',
          message: 'This license already has Lifetime access—no renewal needed.',
        });
      }

      let effectiveSoftwareId = lic.softwareId;
      let sw = effectiveSoftwareId ? await fetchSoftwareDocFresh(effectiveSoftwareId) : null;
      if (!sw && effectiveSoftwareId) {
        const redirectMap = await fetchSlugRedirects();
        let curr = effectiveSoftwareId;
        for (let i = 0; i < 5; i += 1) {
          const next = redirectMap[curr];
          if (!next || next === curr) break;
          curr = next;
        }
        if (curr !== effectiveSoftwareId) {
          effectiveSoftwareId = curr;
          sw = await fetchSoftwareDocFresh(effectiveSoftwareId);
        }
      }
      if (!sw || sw.status !== 'active') {
        return res.status(404).json({
          error: 'software_not_found',
          message: 'This software package is unavailable or no longer active.',
        });
      }

      let planId = 'standard';
      let planName = 'Standard License';
      let durationDays = 365;
      let originalAmount = sw.price;

      if (sw.plans.length > 0) {
        const matchedPlan = requestedPlanId
          ? sw.plans.find((p) => p.id === requestedPlanId)
          : sw.plans[0];
        if (!matchedPlan) {
          return res.status(400).json({
            error: 'invalid_plan',
            message: 'The selected renewal plan is no longer available. Please refresh the page.',
          });
        }
        planId = matchedPlan.id;
        planName = matchedPlan.name;
        durationDays = matchedPlan.durationDays;
        originalAmount = matchedPlan.price;
      }

      originalAmount = roundMoney2(originalAmount);
      if (originalAmount <= 0) {
        return res.status(400).json({
          error: 'software_is_free',
          message: 'This plan has no charge and cannot be purchased as a paid renewal.',
        });
      }

      let appliedCoupon: FirestoreCouponDoc | null = null;
      let discountAmount = 0;
      let finalAmount = originalAmount;

      if (rawCouponCode) {
        const couponDoc = await fetchCouponDocFresh(rawCouponCode);
        const evalRes = evaluateCouponForSoftware(couponDoc, sw.id, originalAmount);
        if (!evalRes.ok) {
          return res.status(400).json({ error: evalRes.code, message: evalRes.message });
        }
        appliedCoupon = couponDoc;
        discountAmount = evalRes.discountAmount;
        finalAmount = evalRes.finalAmount;

        if (finalAmount <= 0) {
          return res.status(400).json({
            error: 'coupon_makes_free',
            message: 'This coupon covers the full price. No payment transaction is required.',
          });
        }
      }

      const customerName =
        String(req.body?.customerName || '').trim().slice(0, 100) || 'Renewal Customer';
      const customerEmail =
        String(req.body?.customerEmail || '').trim().slice(0, 200) || 'renewal@toolpotro.local';

      return withTrxLock(cleanTrx, async () => {
        const usedElsewhere = await isTrxIdAlreadyVerifiedElsewhere(cleanTrx);
        if (usedElsewhere) {
          return res.status(409).json({
            error: 'trx_already_used',
            message: 'This Transaction ID (TrxID) has already been used for another order.',
          });
        }

        const state = loadSmsState();
        const fsSmsMeta = await fetchSmsTransactionDocWithMeta(cleanTrx);
        const smsReceipt = fsSmsMeta?.receipt || state.receipts[cleanTrx];
        if (fsSmsMeta?.receipt) {
          state.receipts[cleanTrx] = fsSmsMeta.receipt;
        }

        let isMatchedNow = false;
        let mismatchReason: string | undefined;
        let canAtomicallyMarkSmsMatched = false;

        if (smsReceipt) {
          if (smsReceipt.status === 'matched' || smsReceipt.status === 'ignored') {
            return res.status(409).json({
              error: 'trx_already_used',
              message: 'This Transaction ID (TrxID) has already been used or marked unavailable.',
            });
          }

          const check = evaluateSmsMatch({
            receipt: smsReceipt,
            expectedProvider: paymentMethod,
            expectedPhone: senderPhone,
            expectedAmount: finalAmount,
          });

          if (check.ok) {
            isMatchedNow = true;
            canAtomicallyMarkSmsMatched = Boolean(fsSmsMeta?.updateTime);
          } else if (check.reason === 'already_used') {
            return res.status(409).json({
              error: 'trx_already_used',
              message: 'This Transaction ID (TrxID) has already been used for another order.',
            });
          } else if (check.reason === 'insufficient_amount') {
            const sym = sw.currency === 'BDT' ? '৳' : '$';
            mismatchReason = `Received amount (${sym}${smsReceipt.amount}) is less than required (${sym}${finalAmount}).`;
          } else if (check.reason === 'provider_mismatch') {
            mismatchReason = `Payment method mismatch: SMS is from ${smsReceipt.provider.toUpperCase()}, but ${paymentMethod.toUpperCase()} was selected.`;
          } else if (check.reason === 'phone_mismatch') {
            mismatchReason = 'Sender phone number does not match the received payment SMS.';
          }
        }

        const nowMs = Date.now();
        const orderId = generateSecureOrderId(nowMs);
        const previousExpiresAtMs = Number(lic.expiresAtMs || 0);
        const computedExpiresAtMs =
          durationDays === 0
            ? 0
            : Math.floor(
                (previousExpiresAtMs > nowMs ? previousExpiresAtMs : nowMs) +
                  durationDays * 86400 * 1000
              );

        const docRoot = `projects/${cfg.projectId}/databases/${cfg.databaseId}/documents`;
        const baseUrl = `https://firestore.googleapis.com/v1/${docRoot}`;

        const orderFields: Record<string, FirestoreRestValue> = {
          orderId: { stringValue: orderId },
          softwareId: { stringValue: sw.id },
          softwareName: { stringValue: sw.name },
          planId: { stringValue: planId },
          planName: { stringValue: planName },
          durationDays: { integerValue: String(durationDays) },
          currency: { stringValue: sw.currency },
          amount: { doubleValue: finalAmount },
          originalAmount: { doubleValue: originalAmount },
          discountAmount: { doubleValue: discountAmount },
          pricingSource: { stringValue: 'server' },
          paymentMethod: { stringValue: paymentMethod },
          customerName: { stringValue: customerName },
          customerEmail: { stringValue: customerEmail.includes('@') ? customerEmail : 'renewal@toolpotro.local' },
          senderPhone: { stringValue: senderPhone },
          trxId: { stringValue: cleanTrx },
          licenseKey: { stringValue: rawKey },
          orderType: { stringValue: 'renewal' },
          renewalApplied: { booleanValue: isMatchedNow },
          previousExpiresAtMs: { integerValue: String(previousExpiresAtMs) },
          status: { stringValue: isMatchedNow ? 'verified' : 'provisional' },
          graceUntilMs: { integerValue: String(nowMs) },
          expiresAtMs: { integerValue: String(isMatchedNow ? computedExpiresAtMs : previousExpiresAtMs) },
        };
        if (appliedCoupon) {
          orderFields.couponCode = { stringValue: appliedCoupon.code };
        }

        const writes: Array<Record<string, unknown>> = [
          {
            update: { name: `${docRoot}/orders/${orderId}`, fields: orderFields },
            currentDocument: { exists: false },
            updateTransforms: [
              { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
              { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
            ],
          },
        ];

        // Extend the license ONLY when SMS payment is verified!
        if (isMatchedNow) {
          writes.push({
            update: {
              name: `${docRoot}/licenses/${rawKey}`,
              fields: {
                status: { stringValue: 'verified' },
                expiresAtMs: { integerValue: String(computedExpiresAtMs) },
                planId: { stringValue: planId },
                planName: { stringValue: planName },
                durationDays: { integerValue: String(durationDays) },
              },
            },
            updateMask: {
              fieldPaths: ['status', 'expiresAtMs', 'planId', 'planName', 'durationDays'],
            },
            updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
          });
        }

        if (appliedCoupon && appliedCoupon.updateTime) {
          writes.push({
            update: {
              name: `${docRoot}/coupons/${appliedCoupon.code}`,
              fields: {
                usedCount: { integerValue: String(appliedCoupon.usedCount + 1) },
              },
            },
            updateMask: { fieldPaths: ['usedCount'] },
            currentDocument: { updateTime: appliedCoupon.updateTime },
            updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
          });
        }

        if (isMatchedNow && canAtomicallyMarkSmsMatched && fsSmsMeta?.updateTime) {
          const safeSmsId = cleanTrx.replace(/[^a-zA-Z0-9_-]/g, '_');
          writes.push({
            update: {
              name: `${docRoot}/smsTransactions/${safeSmsId}`,
              fields: {
                status: { stringValue: 'matched' },
                matchedOrderId: { stringValue: orderId },
                matchedLicenseKey: { stringValue: rawKey },
              },
            },
            updateMask: { fieldPaths: ['status', 'matchedOrderId', 'matchedLicenseKey'] },
            currentDocument: { updateTime: fsSmsMeta.updateTime },
            updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
          });
        }

        const commitResp = await fetch(`${baseUrl}:commit`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ writes }),
          signal: AbortSignal.timeout(5000),
        });

        if (!commitResp.ok) {
          const errText = await commitResp.text().catch(() => '');
          if (commitResp.status === 409 || errText.includes('FAILED_PRECONDITION') || errText.includes('ABORTED')) {
            return res.status(409).json({
              error: 'concurrent_conflict',
              message:
                'This coupon or transaction was just updated by another request. Please try again.',
            });
          }
          lastFirestoreSyncError = `Renewal commit failed (${commitResp.status}): ${errText.slice(0, 140)}`;
          return res.status(502).json({
            error: 'renewal_commit_failed',
            message: 'Could not save your renewal request right now. Please try again in a moment.',
          });
        }

        if (isMatchedNow) {
          invalidateLicenseCache(rawKey);
          if (smsReceipt) {
            smsReceipt.status = 'matched';
            smsReceipt.matchedOrderId = orderId;
            smsReceipt.matchedLicenseKey = rawKey;
            if (!canAtomicallyMarkSmsMatched) {
              smsReceipt.syncedToFirestore = await markSmsMatchedInFirestore(smsReceipt, orderId, rawKey);
            } else {
              smsReceipt.syncedToFirestore = true;
            }
            state.receipts[cleanTrx] = smsReceipt;
            state.verifiedKeys[rawKey] = {
              trxId: cleanTrx,
              amount: smsReceipt.amount,
              matchedAtMs: nowMs,
            };
            saveSmsState(state);
          }
        }

        return res.status(201).json({
          ok: true,
          orderId,
          licenseKey: rawKey,
          status: isMatchedNow ? 'verified' : 'pending',
          mismatchReason,
          planName,
          durationDays,
          originalAmount,
          discountAmount,
          amount: finalAmount,
          couponCode: appliedCoupon?.code || undefined,
          currency: sw.currency,
          previousExpiresAtMs,
          expiresAtMs: isMatchedNow ? computedExpiresAtMs : previousExpiresAtMs,
          projectedExpiresAtMs: computedExpiresAtMs,
        });
      });
    }
  );

  // Public check: matches a submitted TrxID against Firebase & server-buffered bKash/Nagad SMS receipts.
  // Security: NEVER trusts client-supplied req.body.amount — always reads authoritative amount from Firestore.
  app.post(
    '/api/payments/match-trx',
    paymentActionLimiter,
    express.json({ limit: '16kb' }),
    async (req, res) => {
      const trxId = String(req.body?.trxId || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '');
      const licenseKey = String(req.body?.licenseKey || '').trim().toUpperCase();
      const orderId = String(req.body?.orderId || '').trim();
      let expectedProvider = String(req.body?.paymentMethod || '').trim().toLowerCase();
      let expectedPhone = String(req.body?.senderPhone || '').trim();

      if (!trxId) {
        return res.json({ matched: false });
      }

      return withTrxLock(trxId, async () => {
        // Guard: ensure this TrxID was never already verified on another order/license
        const usedElsewhere = await isTrxIdAlreadyVerifiedElsewhere(trxId, orderId, licenseKey);
        if (usedElsewhere) {
          return res.json({ matched: false, reason: 'already_used' });
        }

        const state = loadSmsState();
        // Prefer Firestore receipt if available (survives Render restarts & holds authoritative matched status)
        const fsReceipt = await fetchSmsTransactionFromFirestore(trxId);
        let receipt = fsReceipt || state.receipts[trxId];

        if (fsReceipt) {
          state.receipts[trxId] = fsReceipt;
        }

        if (!receipt) {
          return res.json({ matched: false });
        }

        // ALWAYS fetch authoritative order/license metadata from Firestore (never trust client amount)
        const orderMeta = orderId ? await fetchOrderPaymentMeta(orderId) : null;
        const lic = licenseKey ? await fetchLicenseDoc(licenseKey) : null;

        const authPricing = await resolveAuthoritativeOrderAmount({ orderMeta, lic });
        if (!authPricing.found || authPricing.expectedAmount <= 0) {
          return res.json({ matched: false, reason: 'order_not_found' });
        }
        const expectedAmount = authPricing.expectedAmount;

        if (orderMeta) {
          if (!expectedProvider) expectedProvider = orderMeta.paymentMethod || '';
          if (!expectedPhone) expectedPhone = orderMeta.senderPhone || '';
        }
        if (lic) {
          const isResub = lic.resubmittedTrxId === trxId;
          if (!expectedProvider) {
            expectedProvider =
              (isResub ? lic.resubmittedPaymentMethod : undefined) || lic.paymentMethod || '';
          }
          if (!expectedPhone) {
            expectedPhone = (isResub ? lic.resubmittedPhone : undefined) || lic.senderPhone || '';
          }
        }

        const check = evaluateSmsMatch({
          receipt,
          expectedProvider,
          expectedPhone,
          expectedAmount,
          targetOrderId: orderId || lic?.orderId,
          targetLicenseKey: licenseKey || orderMeta?.licenseKey,
        });

        if (!check.ok) {
          saveSmsState(state);
          return res.json({
            matched: false,
            reason: check.reason,
            paidAmount: receipt.amount,
            expectedAmount,
            receivedProvider: receipt.provider,
            expectedProvider: expectedProvider || undefined,
          });
        }

        const resolvedOrderId = orderId || lic?.orderId || receipt.matchedOrderId || '';
        const resolvedLicenseKey =
          licenseKey || orderMeta?.licenseKey || receipt.matchedLicenseKey || '';

        receipt.status = 'matched';
        if (resolvedOrderId) receipt.matchedOrderId = resolvedOrderId;
        if (resolvedLicenseKey) {
          receipt.matchedLicenseKey = resolvedLicenseKey;
          state.verifiedKeys[resolvedLicenseKey] = {
            trxId,
            amount: receipt.amount,
            matchedAtMs: Date.now(),
          };
        }

        const syncedMatch = await markSmsMatchedInFirestore(
          receipt,
          resolvedOrderId,
          resolvedLicenseKey
        );
        receipt.syncedToFirestore = syncedMatch;
        state.receipts[trxId] = receipt;
        saveSmsState(state);

        let nextExpiresAtMs: number | undefined;
        if (resolvedLicenseKey) {
          if (orderMeta?.orderType === 'renewal' && resolvedOrderId) {
            const renewalRes = await applyRenewalOrderAtomically(resolvedOrderId, resolvedLicenseKey);
            if (renewalRes.applied) {
              nextExpiresAtMs = renewalRes.nextExpiresAtMs;
            }
          } else {
            await promoteLicenseViaServiceAccount(resolvedLicenseKey, resolvedOrderId);
          }
        }

        return res.json({
          matched: true,
          trxId,
          amount: receipt.amount,
          expectedAmount,
          provider: receipt.provider,
          expiresAtMs: nextExpiresAtMs,
        });
      });
    }
  );

  // Public In-App License Verification API (for Windows .exe, Android .apk, Chrome extensions & /license page)
  app.options('/api/license/verify', (_req, res) => {
    res
      .set('Access-Control-Allow-Origin', '*')
      .set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
      .set('Access-Control-Allow-Headers', 'Content-Type')
      .status(204)
      .end();
  });

  // Admin-only instant cache invalidation after license/software edits, revokes, or device resets
  app.post(
    '/api/license/cache-invalidate',
    adminApiLimiter,
    requireAdminMiddleware,
    express.json({ limit: '8kb' }),
    (req, res) => {
      const clearAll = req.body?.clearAll === true;
      const licenseKey = String(req.body?.licenseKey || '').trim().toUpperCase();
      if (clearAll) {
        invalidateLicenseCache();
        softwareMetaCache.clear();
        redirectsCache = null;
      } else if (licenseKey) {
        invalidateLicenseCache(licenseKey);
      }
      res.json({ ok: true, cachedCount: licenseDocCache.size });
    }
  );

  const handleLicenseVerify = async (req: express.Request, res: express.Response) => {
    res.set('Access-Control-Allow-Origin', '*');
    const rawKey = String(req.query.key || req.body?.key || '')
      .trim()
      .toUpperCase();
    const deviceId = String(req.query.deviceId || req.body?.deviceId || '')
      .trim()
      .replace(/[^a-zA-Z0-9._:@-]/g, '')
      .slice(0, 120);
    const requestedSoftwareId = String(req.query.softwareId || req.body?.softwareId || '')
      .trim()
      .slice(0, 128);
    const requestTransfer =
      req.body?.transfer === true ||
      String(req.query.transfer || '').toLowerCase() === 'true';

    const origin = resolveRequestOrigin(req) || 'https://toolpotro.onrender.com';

    if (!rawKey || !/^[A-Z0-9-]{8,64}$/.test(rawKey)) {
      return res.status(400).json({
        valid: false,
        status: 'invalid_key',
        message: 'Invalid license key format.',
      });
    }

    const lic = await fetchLicenseDoc(rawKey);
    if (!lic) {
      return res.status(404).json({
        valid: false,
        status: 'not_found',
        message: 'License key not found.',
      });
    }

    const resolveCanonicalSoftwareId = (id: string, map: Record<string, string>) => {
      let curr = id;
      for (let i = 0; i < 5; i += 1) {
        const next = map[curr];
        if (!next || next === curr) break;
        curr = next;
      }
      return curr;
    };

    let licenseGroupId = '';
    let effectiveSoftwareId = lic.softwareId;
    let sourceMeta = lic.softwareId ? await fetchPublicSoftwareMeta(lic.softwareId) : null;
    let redirectMap: Record<string, string> | null = null;

    // If the license's original software slug was renamed (301 redirect), resolve to the new doc for metadata & URLs
    if (!sourceMeta && lic.softwareId) {
      redirectMap = await fetchSlugRedirects();
      const canonicalLicId = resolveCanonicalSoftwareId(lic.softwareId, redirectMap);
      if (canonicalLicId !== lic.softwareId) {
        effectiveSoftwareId = canonicalLicId;
        sourceMeta = await fetchPublicSoftwareMeta(canonicalLicId);
      }
    }

    if (requestedSoftwareId && requestedSoftwareId !== lic.softwareId) {
      if (!redirectMap) {
        redirectMap = await fetchSlugRedirects();
      }
      const canonicalLicId = resolveCanonicalSoftwareId(lic.softwareId, redirectMap);
      const canonicalReqId = resolveCanonicalSoftwareId(requestedSoftwareId, redirectMap);
      const isRenamedAlias = canonicalLicId === canonicalReqId;

      if (isRenamedAlias) {
        effectiveSoftwareId = canonicalLicId;
        licenseGroupId = sourceMeta?.licenseGroupId || '';
      } else {
        const targetMeta = await fetchPublicSoftwareMeta(canonicalReqId);
        const sameGroup =
          Boolean(sourceMeta?.licenseGroupId) &&
          sourceMeta?.licenseGroupId === targetMeta?.licenseGroupId;
        if (!sameGroup) {
          return res.json({
            valid: false,
            status: 'software_mismatch',
            softwareId: effectiveSoftwareId,
            softwareName: lic.softwareName,
            message: 'This license key does not cover the requested software package.',
          });
        }
        licenseGroupId = sourceMeta?.licenseGroupId || '';
      }
    } else {
      licenseGroupId = sourceMeta?.licenseGroupId || '';
    }

    const maxTransfersPerMonth =
      typeof lic.maxTransfersPerMonth === 'number'
        ? lic.maxTransfersPerMonth
        : typeof sourceMeta?.maxTransfersPerMonth === 'number'
        ? sourceMeta.maxTransfersPerMonth
        : DEFAULT_MAX_TRANSFERS_PER_MONTH;

    const fixUrl = `${origin}/license?key=${encodeURIComponent(rawKey)}`;
    const buyUrl = `${origin}/license?key=${encodeURIComponent(rawKey)}&renew=1`;
    const now = Date.now();

    const currentTransferWindowStart = Number(lic.transferWindowStartMs || 0);
    const activeTransferUsed =
      currentTransferWindowStart > 0 && now - currentTransferWindowStart < THIRTY_DAYS_MS
        ? Math.max(0, Number(lic.transferCount || 0))
        : 0;
    const baseTransfersRemaining = Math.max(0, maxTransfersPerMonth - activeTransferUsed);

    if (lic.status === 'revoked') {
      return res.json({
        valid: false,
        status: 'revoked',
        softwareId: lic.softwareId,
        softwareName: lic.softwareName,
        planName: lic.planName,
        maxDevices: lic.maxDevices,
        activeDevices: (lic.boundDevices || []).length,
        maxTransfersPerMonth,
        transfersRemaining: baseTransfersRemaining,
        fixUrl,
        buyUrl,
        message: 'This license key has been revoked.',
      });
    }

    if (lic.expiresAtMs > 0 && now > lic.expiresAtMs) {
      return res.json({
        valid: false,
        status: 'expired',
        softwareId: lic.softwareId,
        softwareName: lic.softwareName,
        planName: lic.planName,
        expiresAtMs: lic.expiresAtMs,
        maxDevices: lic.maxDevices,
        activeDevices: (lic.boundDevices || []).length,
        maxTransfersPerMonth,
        transfersRemaining: baseTransfersRemaining,
        buyUrl,
        fixUrl,
        message: 'Subscription period has expired. Please renew.',
      });
    }

    // Check Firebase & server-side SMS state in case SMS arrived or was matched before Admin synced Firestore
    const state = loadSmsState();
    let effectiveStatus = lic.status;

    if (effectiveStatus !== 'verified') {
      if (effectiveStatus === 'provisional' && state.verifiedKeys[rawKey]) {
        effectiveStatus = 'verified';
      } else {
        const candidateTrx = (lic.resubmittedTrxId || lic.trxId || '').toUpperCase().trim();
        if (candidateTrx) {
          await withTrxLock(candidateTrx, async () => {
            const fsSms = await fetchSmsTransactionFromFirestore(candidateTrx);
            const smsMatch = fsSms || state.receipts[candidateTrx];
            if (fsSms) {
              state.receipts[candidateTrx] = fsSms;
            }
            if (!smsMatch) return;

            const usedElsewhere = await isTrxIdAlreadyVerifiedElsewhere(
              candidateTrx,
              lic.orderId,
              rawKey
            );
            if (usedElsewhere) return;

            const isResub = Boolean(lic.resubmittedTrxId && lic.resubmittedTrxId === candidateTrx);
            let expectedProvider: string | undefined = isResub
              ? lic.resubmittedPaymentMethod || lic.paymentMethod
              : lic.paymentMethod;
            let expectedPhone: string | undefined = isResub
              ? lic.resubmittedPhone || lic.senderPhone
              : lic.senderPhone;

            let expectedAmount = lic.amount;
            if ((!expectedProvider || !expectedPhone || lic.pricingSource !== 'server') && lic.orderId) {
              const orderMeta = await fetchOrderPaymentMeta(lic.orderId);
              if (orderMeta) {
                if (!expectedProvider) expectedProvider = orderMeta.paymentMethod;
                if (!expectedPhone) expectedPhone = orderMeta.senderPhone;
                if (orderMeta.pricingSource === 'server' || (orderMeta.amount > 0 && expectedAmount <= 0)) {
                  expectedAmount = orderMeta.amount;
                }
              }
            }

            if (expectedAmount <= 0) return;

            const check = evaluateSmsMatch({
              receipt: smsMatch,
              expectedProvider,
              expectedPhone,
              expectedAmount,
              targetOrderId: lic.orderId,
              targetLicenseKey: rawKey,
            });

            if (check.ok) {
              smsMatch.status = 'matched';
              smsMatch.matchedLicenseKey = rawKey;
              smsMatch.matchedOrderId = lic.orderId;
              const syncedMatch = await markSmsMatchedInFirestore(smsMatch, lic.orderId, rawKey);
              smsMatch.syncedToFirestore = syncedMatch;
              state.receipts[candidateTrx] = smsMatch;
              state.verifiedKeys[rawKey] = {
                trxId: smsMatch.trxId,
                amount: smsMatch.amount,
                matchedAtMs: now,
              };
              saveSmsState(state);
              effectiveStatus = 'verified';
              await promoteLicenseViaServiceAccount(rawKey, lic.orderId);
            }
          });
        }
      }
    }

    if (effectiveStatus === 'payment_required') {
      return res.json({
        valid: false,
        status: 'payment_required',
        softwareId: lic.softwareId,
        softwareName: lic.softwareName,
        planName: lic.planName,
        fixUrl,
        buyUrl,
        message: 'Payment could not be verified. Please submit valid bKash/Nagad payment.',
      });
    }

    if (effectiveStatus === 'provisional' && lic.graceUntilMs > 0 && now > lic.graceUntilMs) {
      return res.json({
        valid: false,
        status: 'payment_required',
        softwareId: lic.softwareId,
        softwareName: lic.softwareName,
        planName: lic.planName,
        graceEnded: true,
        fixUrl,
        buyUrl,
        message: 'Verification grace window ended without matching payment. Please complete payment.',
      });
    }

    // Automatic device lock + rolling 30-day device transfer check
    let activeBoundDevices = lic.boundDevices;
    let windowStartMs = lic.transferWindowStartMs || now;
    let usedTransfers = lic.transferCount || 0;
    if (now - windowStartMs >= THIRTY_DAYS_MS) {
      windowStartMs = now;
      usedTransfers = 0;
    }
    let transfersRemaining = Math.max(0, maxTransfersPerMonth - usedTransfers);

    if (deviceId && !activeBoundDevices.includes(deviceId)) {
      const deviceResult = await withLicenseLock(rawKey, async () => {
        const fresh = (await fetchLicenseDoc(rawKey)) || lic;
        const currDevices = [...fresh.boundDevices];
        if (currDevices.includes(deviceId)) {
          return {
            ok: true as const,
            boundDevices: currDevices,
            usedTransfers: fresh.transferCount || 0,
            windowStartMs: fresh.transferWindowStartMs || now,
          };
        }

        let wStart = fresh.transferWindowStartMs || now;
        let tCount = fresh.transferCount || 0;
        if (now - wStart >= THIRTY_DAYS_MS) {
          wStart = now;
          tCount = 0;
        }
        const remaining = Math.max(0, maxTransfersPerMonth - tCount);

        if (currDevices.length < fresh.maxDevices) {
          const nextDevices = [...currDevices, deviceId];
          const updated = await updateLicenseDevicesViaServiceAccount({
            licenseKey: rawKey,
            boundDevices: nextDevices,
            transferCount: tCount,
            transferWindowStartMs: wStart,
            lastTransferredAtMs: fresh.lastTransferredAtMs || 0,
          });
          const nextDoc: FirestoreLicenseDoc = {
            ...fresh,
            status: effectiveStatus,
            boundDevices: nextDevices,
            transferCount: tCount,
            transferWindowStartMs: wStart,
          };
          if (updated) {
            setCachedLicenseDoc(nextDoc);
          }
          return {
            ok: true as const,
            boundDevices: nextDevices,
            usedTransfers: tCount,
            windowStartMs: wStart,
          };
        }

        // Device limit reached — check if transfer is allowed and requested
        if (remaining <= 0) {
          return {
            ok: false as const,
            status: 'transfer_limit_reached' as const,
            transfersRemaining: 0,
            message:
              maxTransfersPerMonth === 0
                ? `Device limit reached (${fresh.maxDevices} device allowed). Transfers are disabled for this license.`
                : `Monthly device transfer limit reached (${maxTransfersPerMonth}/30 days). Contact support to reset devices.`,
          };
        }

        if (!requestTransfer) {
          return {
            ok: false as const,
            status: 'device_already_active' as const,
            transfersRemaining: remaining,
            message: `This license key is already active on another device (${currDevices.length}/${fresh.maxDevices}). Confirm to deactivate the previous device and move it here (${remaining} transfer${remaining === 1 ? '' : 's'} left this month).`,
          };
        }

        // Perform safe atomic-locked transfer (drop oldest bound device, add new deviceId)
        const nextDevices = [...currDevices.slice(Math.max(0, currDevices.length - fresh.maxDevices + 1)), deviceId];
        const nextCount = tCount + 1;
        const saved = await updateLicenseDevicesViaServiceAccount({
          licenseKey: rawKey,
          boundDevices: nextDevices,
          transferCount: nextCount,
          transferWindowStartMs: wStart,
          lastTransferredAtMs: now,
        });
        if (!saved) {
          return {
            ok: false as const,
            status: 'transfer_unavailable' as const,
            transfersRemaining: remaining,
            message: 'Could not transfer license right now. Please try again shortly.',
          };
        }

        setCachedLicenseDoc({
          ...fresh,
          status: effectiveStatus,
          boundDevices: nextDevices,
          transferCount: nextCount,
          transferWindowStartMs: wStart,
          lastTransferredAtMs: now,
        });

        return {
          ok: true as const,
          boundDevices: nextDevices,
          usedTransfers: nextCount,
          windowStartMs: wStart,
        };
      });

      if (!deviceResult.ok) {
        return res.json({
          valid: false,
          status: deviceResult.status,
          canTransfer: deviceResult.status === 'device_already_active',
          softwareId: lic.softwareId,
          softwareName: lic.softwareName,
          planName: lic.planName,
          maxDevices: lic.maxDevices,
          maxTransfersPerMonth,
          transfersRemaining: deviceResult.transfersRemaining,
          fixUrl,
          buyUrl,
          message: deviceResult.message,
        });
      }

      activeBoundDevices = deviceResult.boundDevices;
      usedTransfers = deviceResult.usedTransfers;
      windowStartMs = deviceResult.windowStartMs;
      transfersRemaining = Math.max(0, maxTransfersPerMonth - usedTransfers);
    }

    return res.json({
      valid: true,
      status: effectiveStatus,
      softwareId: lic.softwareId,
      softwareName: lic.softwareName,
      ...(licenseGroupId ? { licenseGroupId } : {}),
      planName: lic.planName,
      expiresAtMs: lic.expiresAtMs,
      graceUntilMs: lic.graceUntilMs,
      maxDevices: lic.maxDevices,
      activeDevices: activeBoundDevices.length,
      maxTransfersPerMonth,
      transfersRemaining,
      fixUrl,
      buyUrl,
    });
  };

  app.get('/api/license/verify', publicApiLimiter, handleLicenseVerify);
  app.post('/api/license/verify', publicApiLimiter, express.json({ limit: '8kb' }), handleLicenseVerify);

  // ---------------------------------------------------------------------------
  // Verified Customer Reviews APIs (24h in-memory cache to minimize Firestore reads)
  // ---------------------------------------------------------------------------
  interface StoredReviewDoc {
    id: string;
    softwareId: string;
    softwareName: string;
    reviewerName: string;
    reviewerEmail: string;
    maskedEmail: string;
    rating: number;
    comment: string;
    avatarSeed: string;
    sourceType: 'paid_license' | 'free_passkey';
    passkeyRef: string;
    verified: boolean;
    status: 'published' | 'hidden';
    adminReply: string;
    createdAtMs: number;
    updatedAtMs: number;
  }

  const REVIEWS_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
  let reviewsCache: { expiresAtMs: number; items: StoredReviewDoc[] } | null = null;
  let reviewsFetchPromise: Promise<StoredReviewDoc[]> | null = null;
  const reviewKeyLocks = new Map<string, Promise<void>>();

  async function withReviewKeyLock<T>(keyRaw: string, fn: () => Promise<T>): Promise<T> {
    const key = keyRaw.toUpperCase().trim() || '__empty__';
    const prev = reviewKeyLocks.get(key) || Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((res) => {
      release = res;
    });
    const chain = prev.then(() => gate);
    reviewKeyLocks.set(key, chain);
    await prev;
    try {
      return await fn();
    } finally {
      release();
      if (reviewKeyLocks.get(key) === chain) {
        reviewKeyLocks.delete(key);
      }
    }
  }

  function maskReviewerEmail(raw?: string): string {
    const clean = String(raw || '').trim().toLowerCase();
    if (!clean || !clean.includes('@')) return '';
    const [local, domain] = clean.split('@');
    if (!local || !domain) return '';
    const prefix = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
    return `${prefix}***@${domain}`;
  }

  function generateFreeReviewToken(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = crypto.randomBytes(8);
    let out = '';
    for (let i = 0; i < 8; i++) {
      out += chars[bytes[i] % chars.length];
      if (i === 3) out += '-';
    }
    return `TP-REV-${out}`;
  }

  function parseReviewDoc(docName: string, f?: Record<string, FirestoreRestValue>): StoredReviewDoc | null {
    if (!f) return null;
    const id = docName.split('/').pop() || '';
    if (!id) return null;
    const ratingRaw = Math.round(readNum(f.rating, 5));
    const rating = Math.max(1, Math.min(5, ratingRaw));
    const sourceRaw = f.sourceType?.stringValue;
    const sourceType: 'paid_license' | 'free_passkey' =
      sourceRaw === 'paid_license' ? 'paid_license' : 'free_passkey';
    const statusRaw = f.status?.stringValue;
    const status: 'published' | 'hidden' = statusRaw === 'hidden' ? 'hidden' : 'published';
    return {
      id,
      softwareId: String(f.softwareId?.stringValue || '').trim(),
      softwareName: String(f.softwareName?.stringValue || '').trim(),
      reviewerName: String(f.reviewerName?.stringValue || '').trim(),
      reviewerEmail: String(f.reviewerEmail?.stringValue || '').trim(),
      maskedEmail: String(f.maskedEmail?.stringValue || '').trim(),
      rating,
      comment: String(f.comment?.stringValue || '').trim(),
      avatarSeed: String(f.avatarSeed?.stringValue || id).trim(),
      sourceType,
      passkeyRef: String(f.passkeyRef?.stringValue || '').trim(),
      verified: Boolean(f.verified?.booleanValue),
      status,
      adminReply: String(f.adminReply?.stringValue || '').trim(),
      createdAtMs: Math.max(0, Math.floor(readNum(f.createdAtMs, 0))),
      updatedAtMs: Math.max(0, Math.floor(readNum(f.updatedAtMs, 0))),
    };
  }

  async function loadAllReviewsCached(forceRefresh = false): Promise<StoredReviewDoc[]> {
    const now = Date.now();
    if (!forceRefresh && reviewsCache && reviewsCache.expiresAtMs > now) {
      return reviewsCache.items;
    }
    if (!forceRefresh && reviewsFetchPromise) {
      return reviewsFetchPromise;
    }

    const fetcher = (async () => {
      const cfg = getFirebasePublicConfig();
      const token = await getFirebaseAdminAccessToken();
      if (!cfg.projectId || !token) {
        return reviewsCache?.items || [];
      }
      const docRoot = `projects/${cfg.projectId}/databases/${cfg.databaseId}/documents`;
      const all: StoredReviewDoc[] = [];
      let pageToken = '';
      for (let guard = 0; guard < 10; guard++) {
        const url = `https://firestore.googleapis.com/v1/${docRoot}/reviews?pageSize=300${
          pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''
        }`;
        const resp = await fetch(url, {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(5000),
        });
        if (!resp.ok) break;
        const json = (await resp.json()) as {
          documents?: Array<{ name: string; fields?: Record<string, FirestoreRestValue> }>;
          nextPageToken?: string;
        };
        for (const docItem of json.documents || []) {
          const parsed = parseReviewDoc(docItem.name, docItem.fields);
          if (parsed) all.push(parsed);
        }
        if (!json.nextPageToken) break;
        pageToken = json.nextPageToken;
      }
      all.sort((a, b) => b.createdAtMs - a.createdAtMs);
      reviewsCache = { expiresAtMs: Date.now() + REVIEWS_CACHE_TTL_MS, items: all };
      return all;
    })();

    reviewsFetchPromise = fetcher;
    try {
      return await fetcher;
    } finally {
      if (reviewsFetchPromise === fetcher) {
        reviewsFetchPromise = null;
      }
    }
  }

  function toPublicReview(r: StoredReviewDoc) {
    return {
      id: r.id,
      softwareId: r.softwareId,
      reviewerName: r.reviewerName,
      maskedEmail: r.maskedEmail,
      rating: r.rating,
      comment: r.comment,
      avatarSeed: r.avatarSeed,
      sourceType: r.sourceType,
      verified: r.verified,
      ...(r.adminReply ? { adminReply: r.adminReply } : {}),
    };
  }

  function computeSoftwareReviewStats(items: StoredReviewDoc[], softwareId: string) {
    const published = items.filter((r) => r.softwareId === softwareId && r.status === 'published');
    const dist: Record<string, number> = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
    let sum = 0;
    for (const r of published) {
      const k = String(Math.max(1, Math.min(5, Math.round(r.rating))));
      dist[k] = (dist[k] || 0) + 1;
      sum += r.rating;
    }
    const count = published.length;
    const avg = count > 0 ? Math.round((sum / count) * 10) / 10 : 0;
    return { published, ratingAvg: avg, ratingCount: count, distribution: dist };
  }

  // Issue a single-use review passkey after a free or freemium software download
  app.post(
    '/api/reviews/issue-free-token',
    publicApiLimiter,
    express.json({ limit: '4kb' }),
    async (req, res) => {
      const softwareId = String(req.body?.softwareId || '').trim();
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(softwareId)) {
        return res.status(400).json({ error: 'invalid_software', message: 'Invalid software ID.' });
      }
      const sw = await fetchSoftwareDocFresh(softwareId);
      if (!sw || sw.status !== 'active') {
        return res.status(404).json({ error: 'not_found', message: 'Software not found.' });
      }
      if (sw.pricingMode === 'paid_download' && sw.price > 0) {
        return res.status(400).json({
          error: 'paid_software',
          message: 'Use your purchased license key to review this paid software.',
        });
      }

      const token = await getFirebaseAdminAccessToken();
      const cfg = getFirebasePublicConfig();
      if (!token || !cfg.projectId) {
        return res.status(503).json({
          error: 'service_unavailable',
          message: 'Review passkey service is temporarily unavailable.',
        });
      }

      const code = generateFreeReviewToken();
      const nowMs = Date.now();
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        cfg.projectId
      )}/databases/${encodeURIComponent(cfg.databaseId)}/documents/reviewTokens/${encodeURIComponent(
        code
      )}`;

      try {
        const resp = await fetch(url, {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            fields: {
              token: { stringValue: code },
              softwareId: { stringValue: sw.id },
              softwareName: { stringValue: sw.name.slice(0, 120) },
              used: { booleanValue: false },
              createdAtMs: { integerValue: String(nowMs) },
            },
          }),
          signal: AbortSignal.timeout(4000),
        });
        if (!resp.ok) {
          return res.status(500).json({
            error: 'token_save_failed',
            message: 'Could not generate a review passkey right now.',
          });
        }
        return res.json({ ok: true, token: code });
      } catch {
        return res.status(500).json({
          error: 'token_save_failed',
          message: 'Could not generate a review passkey right now.',
        });
      }
    }
  );

  // Public cached reviews list (no raw emails, no passkeys, no dates exposed)
  app.get('/api/reviews', publicApiLimiter, async (req, res) => {
    const softwareId = String(req.query.softwareId || '').trim();
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(softwareId)) {
      return res.status(400).json({ error: 'invalid_software', message: 'Invalid software ID.' });
    }
    const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
    const limit = Math.max(1, Math.min(30, Math.floor(Number(req.query.limit) || 10)));

    try {
      const all = await loadAllReviewsCached(false);
      const { published, ratingAvg, ratingCount, distribution } = computeSoftwareReviewStats(
        all,
        softwareId
      );
      const start = (page - 1) * limit;
      const slice = published.slice(start, start + limit).map(toPublicReview);
      return res.json({
        ok: true,
        softwareId,
        ratingAvg,
        ratingCount,
        distribution,
        reviews: slice,
        total: ratingCount,
        page,
        hasMore: start + slice.length < ratingCount,
      });
    } catch {
      return res.json({
        ok: true,
        softwareId,
        ratingAvg: 0,
        ratingCount: 0,
        distribution: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
        reviews: [],
        total: 0,
        page,
        hasMore: false,
      });
    }
  });

  // Submit a passkey- or license-verified customer review
  app.post(
    '/api/reviews/submit',
    publicApiLimiter,
    express.json({ limit: '16kb' }),
    async (req, res) => {
      const softwareId = String(req.body?.softwareId || '').trim();
      const reviewerName = String(req.body?.reviewerName || '').trim().slice(0, 80);
      const reviewerEmail = String(req.body?.reviewerEmail || '').trim().toLowerCase().slice(0, 200);
      const comment = String(req.body?.comment || '').trim().slice(0, 1500);
      const rating = Math.round(Number(req.body?.rating));
      const rawPasskey = String(req.body?.passkey || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, '');

      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(softwareId)) {
        return res.status(400).json({ error: 'invalid_software', message: 'Invalid software ID.' });
      }
      if (reviewerName.length < 2) {
        return res.status(400).json({ error: 'invalid_name', message: 'Please enter your name (at least 2 characters).' });
      }
      if (reviewerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reviewerEmail)) {
        return res.status(400).json({ error: 'invalid_email', message: 'Please enter a valid email address or leave it blank.' });
      }
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        return res.status(400).json({ error: 'invalid_rating', message: 'Please choose a star rating between 1 and 5.' });
      }
      if (comment.length < 5) {
        return res.status(400).json({ error: 'invalid_comment', message: 'Please write at least 5 characters for your review.' });
      }
      if (!/^[A-Z0-9-]{8,64}$/.test(rawPasskey)) {
        return res.status(400).json({
          error: 'invalid_passkey',
          message: 'Please enter a valid License Key or Free Download Review Passkey.',
        });
      }

      const sw = await fetchSoftwareDocFresh(softwareId);
      if (!sw || sw.status !== 'active') {
        return res.status(404).json({ error: 'not_found', message: 'Software not found.' });
      }

      const token = await getFirebaseAdminAccessToken();
      const cfg = getFirebasePublicConfig();
      if (!token || !cfg.projectId) {
        return res.status(503).json({
          error: 'service_unavailable',
          message: 'Reviews service is temporarily unavailable. Please try again shortly.',
        });
      }

      const docRoot = `projects/${cfg.projectId}/databases/${cfg.databaseId}/documents`;
      const baseUrl = `https://firestore.googleapis.com/v1/${docRoot}`;

      return withReviewKeyLock(rawPasskey, async () => {
        const isFreeToken = rawPasskey.startsWith('TP-REV-');
        let sourceType: 'paid_license' | 'free_passkey' = isFreeToken ? 'free_passkey' : 'paid_license';
        let verified = false;
        let freeTokenToMarkUsed = false;

        if (isFreeToken) {
          const tokRes = await fetch(`${baseUrl}/reviewTokens/${encodeURIComponent(rawPasskey)}`, {
            headers: { Authorization: `Bearer ${token}` },
            signal: AbortSignal.timeout(4000),
          });
          if (!tokRes.ok) {
            return res.status(400).json({
              error: 'passkey_not_found',
              message: 'This review passkey was not found. Download the free version to get a passkey.',
            });
          }
          const tokJson = (await tokRes.json()) as { fields?: Record<string, FirestoreRestValue> };
          const tf = tokJson.fields;
          if (!tf) {
            return res.status(400).json({ error: 'passkey_not_found', message: 'Invalid review passkey.' });
          }
          if (tf.used?.booleanValue === true) {
            return res.status(409).json({
              error: 'passkey_used',
              message: 'This free review passkey has already been used.',
            });
          }
          const tokenSwId = String(tf.softwareId?.stringValue || '').trim();
          if (tokenSwId && tokenSwId !== softwareId) {
            const ownerSwMeta = await fetchPublicSoftwareMeta(tokenSwId);
            const suggestedName = ownerSwMeta?.name || tokenSwId;
            return res.status(400).json({
              error: 'passkey_mismatch',
              message: `This review passkey does not belong to "${sw.name}". It belongs to "${suggestedName}". Please submit your review on that app's page.`,
              suggestedSoftware: {
                id: tokenSwId,
                name: suggestedName,
              },
            });
          }
          sourceType = 'free_passkey';
          verified = false;
          freeTokenToMarkUsed = true;
        } else {
          const lic = await fetchLicenseDoc(rawPasskey, { bypassCache: true });
          if (!lic) {
            return res.status(400).json({
              error: 'license_not_found',
              message: 'License key not found. Check your key or use a free download review passkey.',
            });
          }
          const statusOk = lic.status === 'verified' || (lic.status === 'provisional' && lic.graceUntilMs > Date.now());
          if (!statusOk) {
            return res.status(403).json({
              error: 'license_inactive',
              message: 'Only active/verified license keys can submit verified reviews.',
            });
          }
          // Match exact software OR connected/integrated apps (shared licenseGroupId or linkedSoftwareIds)
          let matchesSw = lic.softwareId === softwareId;
          let licSwMeta: PublicSoftwareMeta | null = null;
          if (!matchesSw) {
            const [fetchedLicSw, targetSwMeta] = await Promise.all([
              fetchPublicSoftwareMeta(lic.softwareId),
              fetchPublicSoftwareMeta(softwareId),
            ]);
            licSwMeta = fetchedLicSw;
            const sameGroup =
              Boolean(licSwMeta?.licenseGroupId) &&
              Boolean(targetSwMeta?.licenseGroupId) &&
              licSwMeta?.licenseGroupId === targetSwMeta?.licenseGroupId;
            const directlyLinked =
              Boolean(licSwMeta?.linkedSoftwareIds?.includes(softwareId)) ||
              Boolean(targetSwMeta?.linkedSoftwareIds?.includes(lic.softwareId));
            if (sameGroup || directlyLinked) {
              matchesSw = true;
            }
          }
          if (!matchesSw) {
            const suggestedName = licSwMeta?.name || lic.softwareName || lic.softwareId;
            return res.status(400).json({
              error: 'license_mismatch',
              message: `This license key does not belong to "${sw.name}". It belongs to "${suggestedName}". Please submit your review on that app's page.`,
              suggestedSoftware: {
                id: lic.softwareId,
                name: suggestedName,
              },
            });
          }

          const allExisting = await loadAllReviewsCached(false);
          const usedCount = allExisting.filter((r) => r.passkeyRef === rawPasskey).length;
          if (usedCount >= 3) {
            return res.status(409).json({
              error: 'review_limit_reached',
              message: 'This license key has already reached the maximum limit of 3 reviews.',
            });
          }
          sourceType = 'paid_license';
          verified = lic.status === 'verified';
        }

        const nowMs = Date.now();
        const reviewId = `rev_${nowMs}_${crypto.randomBytes(4).toString('hex')}`;
        const maskedEmail = maskReviewerEmail(reviewerEmail);
        const avatarSeed = `${reviewerName.toLowerCase()}|${maskedEmail || reviewId}`;

        const fields: Record<string, FirestoreRestValue> = {
          softwareId: { stringValue: sw.id },
          softwareName: { stringValue: sw.name.slice(0, 120) },
          reviewerName: { stringValue: reviewerName },
          reviewerEmail: { stringValue: reviewerEmail },
          maskedEmail: { stringValue: maskedEmail },
          rating: { integerValue: String(rating) },
          comment: { stringValue: comment },
          avatarSeed: { stringValue: avatarSeed.slice(0, 80) },
          sourceType: { stringValue: sourceType },
          passkeyRef: { stringValue: rawPasskey },
          verified: { booleanValue: verified },
          status: { stringValue: 'published' },
          adminReply: { stringValue: '' },
          createdAtMs: { integerValue: String(nowMs) },
          updatedAtMs: { integerValue: String(nowMs) },
        };

        const saveRes = await fetch(`${baseUrl}/reviews/${encodeURIComponent(reviewId)}`, {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ fields }),
          signal: AbortSignal.timeout(5000),
        });
        if (!saveRes.ok) {
          return res.status(500).json({
            error: 'save_failed',
            message: 'Could not save your review right now. Please try again.',
          });
        }

        if (freeTokenToMarkUsed) {
          await fetch(
            `${baseUrl}/reviewTokens/${encodeURIComponent(
              rawPasskey
            )}?updateMask.fieldPaths=used&updateMask.fieldPaths=usedByReviewId`,
            {
              method: 'PATCH',
              headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                fields: {
                  used: { booleanValue: true },
                  usedByReviewId: { stringValue: reviewId },
                },
              }),
              signal: AbortSignal.timeout(4000),
            }
          ).catch(() => {});
        }

        const newDoc: StoredReviewDoc = {
          id: reviewId,
          softwareId: sw.id,
          softwareName: sw.name.slice(0, 120),
          reviewerName,
          reviewerEmail,
          maskedEmail,
          rating,
          comment,
          avatarSeed: avatarSeed.slice(0, 80),
          sourceType,
          passkeyRef: rawPasskey,
          verified,
          status: 'published',
          adminReply: '',
          createdAtMs: nowMs,
          updatedAtMs: nowMs,
        };

        if (reviewsCache) {
          reviewsCache.items = [newDoc, ...reviewsCache.items.filter((r) => r.id !== reviewId)];
        } else {
          reviewsCache = { expiresAtMs: Date.now() + REVIEWS_CACHE_TTL_MS, items: [newDoc] };
        }

        const { ratingAvg, ratingCount, distribution } = computeSoftwareReviewStats(
          reviewsCache.items,
          sw.id
        );
        return res.json({
          ok: true,
          review: toPublicReview(newDoc),
          ratingAvg,
          ratingCount,
          distribution,
        });
      });
    }
  );

  // Admin & Moderator: list all reviews (includes full email, passkeyRef, date, status)
  app.get('/api/admin/reviews', adminApiLimiter, requireAdminMiddleware, async (req, res) => {
    const refresh = String(req.query.refresh || '') === '1';
    try {
      const items = await loadAllReviewsCached(refresh);
      return res.json({ ok: true, reviews: items });
    } catch {
      return res.status(500).json({ error: 'load_failed', message: 'Could not load reviews.' });
    }
  });

  // Admin & Moderator: publish/hide or reply to a review
  app.patch(
    '/api/admin/reviews/:reviewId',
    adminApiLimiter,
    requireAdminMiddleware,
    express.json({ limit: '8kb' }),
    async (req, res) => {
      const reviewId = String(req.params.reviewId || '').trim();
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(reviewId)) {
        return res.status(400).json({ error: 'invalid_id', message: 'Invalid review ID.' });
      }
      const hasStatus = req.body?.status === 'published' || req.body?.status === 'hidden';
      const hasReply = typeof req.body?.adminReply === 'string';
      if (!hasStatus && !hasReply) {
        return res.status(400).json({ error: 'nothing_to_update', message: 'No valid update field provided.' });
      }

      const token = await getFirebaseAdminAccessToken();
      const cfg = getFirebasePublicConfig();
      if (!token || !cfg.projectId) {
        return res.status(503).json({ error: 'service_unavailable', message: 'Firebase service unavailable.' });
      }

      const all = await loadAllReviewsCached(false);
      const existing = all.find((r) => r.id === reviewId);
      if (!existing) {
        return res.status(404).json({ error: 'not_found', message: 'Review not found.' });
      }

      const nowMs = Date.now();
      const mask: string[] = ['updatedAtMs'];
      const fields: Record<string, FirestoreRestValue> = {
        updatedAtMs: { integerValue: String(nowMs) },
      };
      const nextStatus = hasStatus ? (req.body.status as 'published' | 'hidden') : existing.status;
      const nextReply = hasReply ? String(req.body.adminReply).trim().slice(0, 1000) : existing.adminReply;

      if (hasStatus) {
        mask.push('status');
        fields.status = { stringValue: nextStatus };
      }
      if (hasReply) {
        mask.push('adminReply');
        fields.adminReply = { stringValue: nextReply };
      }

      const queryMask = mask.map((m) => `updateMask.fieldPaths=${encodeURIComponent(m)}`).join('&');
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        cfg.projectId
      )}/databases/${encodeURIComponent(cfg.databaseId)}/documents/reviews/${encodeURIComponent(
        reviewId
      )}?${queryMask}`;

      const resp = await fetch(url, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ fields }),
        signal: AbortSignal.timeout(4500),
      });
      if (!resp.ok) {
        return res.status(500).json({ error: 'update_failed', message: 'Could not update review.' });
      }

      const updatedDoc: StoredReviewDoc = {
        ...existing,
        status: nextStatus,
        adminReply: nextReply,
        updatedAtMs: nowMs,
      };
      if (reviewsCache) {
        reviewsCache.items = reviewsCache.items.map((r) => (r.id === reviewId ? updatedDoc : r));
      }
      return res.json({ ok: true, review: updatedDoc });
    }
  );

  // Admin & Moderator: delete a review
  app.delete(
    '/api/admin/reviews/:reviewId',
    adminApiLimiter,
    requireAdminMiddleware,
    async (req, res) => {
      const reviewId = String(req.params.reviewId || '').trim();
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(reviewId)) {
        return res.status(400).json({ error: 'invalid_id', message: 'Invalid review ID.' });
      }
      const token = await getFirebaseAdminAccessToken();
      const cfg = getFirebasePublicConfig();
      if (!token || !cfg.projectId) {
        return res.status(503).json({ error: 'service_unavailable', message: 'Firebase service unavailable.' });
      }

      const all = await loadAllReviewsCached(false);
      const existing = all.find((r) => r.id === reviewId);

      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        cfg.projectId
      )}/databases/${encodeURIComponent(cfg.databaseId)}/documents/reviews/${encodeURIComponent(
        reviewId
      )}`;
      const resp = await fetch(url, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(4500),
      });
      if (!resp.ok && resp.status !== 404) {
        return res.status(500).json({ error: 'delete_failed', message: 'Could not delete review.' });
      }

      if (reviewsCache) {
        reviewsCache.items = reviewsCache.items.filter((r) => r.id !== reviewId);
      }
      return res.json({ ok: true, deletedReview: existing || null });
    }
  );

  // Owner restore helper: re-create a deleted review from audit log snapshot
  app.post(
    '/api/admin/reviews/restore',
    adminApiLimiter,
    requireOwnerMiddleware,
    express.json({ limit: '16kb' }),
    async (req, res) => {
      const r = req.body?.review;
      if (!r || typeof r.id !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(r.id)) {
        return res.status(400).json({ error: 'invalid_review', message: 'Invalid review snapshot.' });
      }
      const token = await getFirebaseAdminAccessToken();
      const cfg = getFirebasePublicConfig();
      if (!token || !cfg.projectId) {
        return res.status(503).json({ error: 'service_unavailable', message: 'Firebase service unavailable.' });
      }

      const restored: StoredReviewDoc = {
        id: r.id,
        softwareId: String(r.softwareId || '').slice(0, 128),
        softwareName: String(r.softwareName || '').slice(0, 120),
        reviewerName: String(r.reviewerName || 'User').slice(0, 80),
        reviewerEmail: String(r.reviewerEmail || '').slice(0, 200),
        maskedEmail: String(r.maskedEmail || maskReviewerEmail(r.reviewerEmail)).slice(0, 120),
        rating: Math.max(1, Math.min(5, Math.round(Number(r.rating) || 5))),
        comment: String(r.comment || '').slice(0, 1500),
        avatarSeed: String(r.avatarSeed || r.id).slice(0, 80),
        sourceType: r.sourceType === 'paid_license' ? 'paid_license' : 'free_passkey',
        passkeyRef: String(r.passkeyRef || 'RESTORED').slice(0, 80),
        verified: Boolean(r.verified),
        status: r.status === 'hidden' ? 'hidden' : 'published',
        adminReply: String(r.adminReply || '').slice(0, 1000),
        createdAtMs: Math.max(0, Math.floor(Number(r.createdAtMs) || Date.now())),
        updatedAtMs: Date.now(),
      };

      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        cfg.projectId
      )}/databases/${encodeURIComponent(cfg.databaseId)}/documents/reviews/${encodeURIComponent(
        restored.id
      )}`;
      const resp = await fetch(url, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fields: {
            softwareId: { stringValue: restored.softwareId },
            softwareName: { stringValue: restored.softwareName },
            reviewerName: { stringValue: restored.reviewerName },
            reviewerEmail: { stringValue: restored.reviewerEmail },
            maskedEmail: { stringValue: restored.maskedEmail },
            rating: { integerValue: String(restored.rating) },
            comment: { stringValue: restored.comment },
            avatarSeed: { stringValue: restored.avatarSeed },
            sourceType: { stringValue: restored.sourceType },
            passkeyRef: { stringValue: restored.passkeyRef },
            verified: { booleanValue: restored.verified },
            status: { stringValue: restored.status },
            adminReply: { stringValue: restored.adminReply },
            createdAtMs: { integerValue: String(restored.createdAtMs) },
            updatedAtMs: { integerValue: String(restored.updatedAtMs) },
          },
        }),
        signal: AbortSignal.timeout(4500),
      });
      if (!resp.ok) {
        return res.status(500).json({ error: 'restore_failed', message: 'Could not restore review.' });
      }
      if (reviewsCache) {
        reviewsCache.items = [restored, ...reviewsCache.items.filter((x) => x.id !== restored.id)].sort(
          (a, b) => b.createdAtMs - a.createdAtMs
        );
      }
      return res.json({ ok: true, review: restored });
    }
  );

  // Check if GitHub Releases storage is configured on server
  app.get('/api/github/status', publicApiLimiter, (_req, res) => {
    const cfg = getGitHubConfig();
    res.json({
      configured: cfg.configured,
      owner: cfg.owner ? cfg.owner : null,
      repo: cfg.repo ? cfg.repo : null,
    });
  });

  // Upload binary file directly to GitHub Releases (Admin Only; verifies auth BEFORE buffering body)
  app.post(
    '/api/github/upload',
    adminApiLimiter,
    requireAdminMiddleware,
    express.raw({ type: 'application/octet-stream', limit: '500mb' }),
    async (req, res) => {
      const cfg = getGitHubConfig();
      if (!cfg.configured) {
        return res.status(400).json({
          error:
            'GitHub Releases is not configured. Set GITHUB_TOKEN, GITHUB_REPO_OWNER, and GITHUB_REPO_NAME in your environment variables.',
        });
      }

      const rawName = String(req.headers['x-file-name'] || `asset_${Date.now()}.bin`);
      const safeName = `${Date.now()}_${rawName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const bodyBuffer = req.body as Buffer;

      if (!Buffer.isBuffer(bodyBuffer) || bodyBuffer.length === 0) {
        return res.status(400).json({ error: 'Empty file payload' });
      }

      try {
        const release = await getOrCreateRelease(cfg.owner, cfg.repo, cfg.tag, cfg.token);
        const uploadBase = release.upload_url.split('{')[0];
        const uploadUrl = `${uploadBase}?name=${encodeURIComponent(safeName)}`;

        const uploadRes = await fetch(uploadUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfg.token}`,
            Accept: 'application/vnd.github+json',
            'Content-Type': 'application/octet-stream',
            'User-Agent': 'Toolpotro-Distribution-Server',
          },
          body: new Uint8Array(bodyBuffer),
        });

        if (!uploadRes.ok) {
          const errText = await uploadRes.text();
          return res.status(uploadRes.status).json({
            error: `GitHub asset upload failed: ${errText}`,
          });
        }

        const asset = (await uploadRes.json()) as {
          id: number;
          name: string;
          size: number;
          browser_download_url: string;
        };

        return res.status(200).json({
          downloadUrl: asset.browser_download_url,
          assetId: asset.id,
          fileName: asset.name,
          size: asset.size,
        });
      } catch (err) {
        return res.status(500).json({
          error: err instanceof Error ? err.message : 'GitHub upload failed',
        });
      }
    }
  );

  // Delete matching GitHub Release assets when software, images, or banners are replaced or deleted (Owner Only)
  app.delete(
    '/api/github/asset',
    adminApiLimiter,
    requireOwnerMiddleware,
    express.json({ limit: '64kb' }),
    async (req, res) => {
      const cfg = getGitHubConfig();
      if (!cfg.configured) {
        return res.status(200).json({ skipped: true });
      }

      const candidateInputs: unknown[] = [
        req.body?.downloadUrl,
        req.body?.thumbnailUrl,
        ...(Array.isArray(req.body?.urls) ? req.body.urls : []),
      ];

      const targetUrls = Array.from(
        new Set(
          candidateInputs
            .filter((u): u is string => typeof u === 'string')
            .map((u) => u.trim())
            .filter((u) => u.includes('github.com/'))
        )
      ).slice(0, 50);

      if (targetUrls.length === 0) {
        return res.status(200).json({ deleted: 0 });
      }

      const targetSet = new Set(targetUrls);

      try {
        const release = await getOrCreateRelease(cfg.owner, cfg.repo, cfg.tag, cfg.token);
        const ghHeaders = {
          Authorization: `Bearer ${cfg.token}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'Toolpotro-Distribution-Server',
        };

        const matchingAssetIds: number[] = [];
        for (let page = 1; page <= 5; page += 1) {
          const listRes = await fetch(
            `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/releases/${release.id}/assets?per_page=100&page=${page}`,
            { headers: ghHeaders }
          );
          if (!listRes.ok) {
            // Fallback to release.assets from initial response if paginated endpoint fails
            if (page === 1 && Array.isArray(release.assets)) {
              for (const asset of release.assets) {
                if (targetSet.has(asset.browser_download_url)) {
                  matchingAssetIds.push(asset.id);
                }
              }
            }
            break;
          }
          const pageAssets = (await listRes.json()) as Array<{
            id: number;
            browser_download_url: string;
          }>;
          for (const asset of pageAssets) {
            if (targetSet.has(asset.browser_download_url)) {
              matchingAssetIds.push(asset.id);
              targetSet.delete(asset.browser_download_url);
            }
          }
          if (targetSet.size === 0 || pageAssets.length < 100) {
            break;
          }
        }

        let deleted = 0;
        for (const assetId of matchingAssetIds) {
          const delRes = await fetch(
            `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/releases/assets/${assetId}`,
            {
              method: 'DELETE',
              headers: ghHeaders,
            }
          );
          if (delRes.ok || delRes.status === 204) {
            deleted += 1;
          }
        }

        return res.status(200).json({ deleted });
      } catch (err) {
        return res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to delete GitHub asset',
        });
      }
    }
  );

  // Social Link Preview Thumbnail Proxy for individual software pages (no 302 redirects for WhatsApp/Meta bots)
  app.get('/api/og-thumbnail/:id', publicApiLimiter, async (req, res) => {
    const sendFallback = () => {
      const fallbackPath = resolveFallbackOgImagePath();
      if (fallbackPath) {
        return res.set('Cache-Control', 'public, max-age=3600').sendFile(fallbackPath);
      }
      return res.status(404).end();
    };

    try {
      const item = await fetchPublicSoftwareMeta(req.params.id);
      const thumbUrl = item?.thumbnailUrl?.trim();
      if (!thumbUrl) {
        return sendFallback();
      }

      if (thumbUrl.startsWith('/') && !thumbUrl.startsWith('//')) {
        const cleanRel = thumbUrl.replace(/^\/+/, '');
        const candidates = [
          path.resolve(__dirname, 'dist', cleanRel),
          path.resolve(__dirname, 'public', cleanRel),
        ];
        for (const candidate of candidates) {
          const distBase = path.resolve(__dirname, 'dist') + path.sep;
          const pubBase = path.resolve(__dirname, 'public') + path.sep;
          if (
            (candidate.startsWith(distBase) || candidate.startsWith(pubBase)) &&
            fs.existsSync(candidate) &&
            fs.statSync(candidate).isFile()
          ) {
            return res.set('Cache-Control', 'public, max-age=3600').sendFile(candidate);
          }
        }
        return sendFallback();
      }

      if (/^https?:\/\//i.test(thumbUrl)) {
        const imgRes = await fetch(thumbUrl, {
          redirect: 'follow',
          signal: AbortSignal.timeout(7000),
          headers: { 'User-Agent': 'Toolpotro-OG-Fetcher/1.0' },
        });
        if (imgRes.ok) {
          const buf = Buffer.from(await imgRes.arrayBuffer());
          if (buf.length > 12 && buf.length <= 5 * 1024 * 1024) {
            let detectedType = '';
            if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
              detectedType = 'image/png';
            } else if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
              detectedType = 'image/jpeg';
            } else if (buf.subarray(0, 4).toString('ascii') === 'GIF8') {
              detectedType = 'image/gif';
            } else if (
              buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
              buf.subarray(8, 12).toString('ascii') === 'WEBP'
            ) {
              detectedType = 'image/webp';
            } else {
              const headerType = (imgRes.headers.get('content-type') || '')
                .split(';')[0]
                .trim()
                .toLowerCase();
              if (
                headerType === 'image/png' ||
                headerType === 'image/jpeg' ||
                headerType === 'image/jpg' ||
                headerType === 'image/gif' ||
                headerType === 'image/webp'
              ) {
                detectedType = headerType === 'image/jpg' ? 'image/jpeg' : headerType;
              }
            }

            if (detectedType) {
              return res
                .status(200)
                .set('Content-Type', detectedType)
                .set('Cache-Control', 'public, max-age=3600')
                .send(buf);
            }
          }
        }
      }

      return sendFallback();
    } catch {
      return sendFallback();
    }
  });

  // Dynamic robots.txt for Googlebot & AI Search Crawlers
  app.get('/robots.txt', pageLimiter, (req, res) => {
    const origin = resolveRequestOrigin(req);
    const lines = [
      'User-agent: *',
      'Allow: /',
      'Allow: /software/',
      'Disallow: /admin',
      'Disallow: /api/',
      ...(origin ? ['', `Sitemap: ${origin}/sitemap.xml`] : []),
    ];
    res.set('Cache-Control', 'public, max-age=3600').type('text/plain').send(lines.join('\n'));
  });

  // Dynamic XML Sitemap of all active software pages + platform directories
  app.get('/sitemap.xml', pageLimiter, async (req, res) => {
    const origin = resolveRequestOrigin(req) || 'https://toolpotro.onrender.com';
    const items = await fetchAllActiveSoftwareForSeo();
    const today = new Date().toISOString().slice(0, 10);

    const staticUrls = [
      { loc: `${origin}/`, lastmod: today, changefreq: 'daily', priority: '1.0' },
      { loc: `${origin}/?platform=Windows`, lastmod: today, changefreq: 'daily', priority: '0.8' },
      { loc: `${origin}/?platform=Android`, lastmod: today, changefreq: 'daily', priority: '0.8' },
      { loc: `${origin}/?platform=Chrome`, lastmod: today, changefreq: 'daily', priority: '0.8' },
      { loc: `${origin}/?platform=macOS`, lastmod: today, changefreq: 'weekly', priority: '0.7' },
    ];

    const softwareUrls = items.map((item) => ({
      loc: `${origin}/software/${encodeURIComponent(item.id)}`,
      lastmod: item.updatedAtIso.slice(0, 10),
      changefreq: 'weekly',
      priority: '0.9',
    }));

    const xmlEntries = [...staticUrls, ...softwareUrls]
      .map(
        (u) => `  <url>
    <loc>${escapeXml(u.loc)}</loc>
    <lastmod>${escapeXml(u.lastmod)}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
      )
      .join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${xmlEntries}
</urlset>`;

    res.set('Cache-Control', 'public, max-age=600').type('application/xml').send(xml);
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.join(distPath, 'index.html');
    const cachedHtml = fs.existsSync(indexHtmlPath)
      ? fs.readFileSync(indexHtmlPath, 'utf-8')
      : '';

    app.use(express.static(distPath, { maxAge: '1d', index: false }));
    app.get('*', pageLimiter, async (req, res) => {
      if (!cachedHtml) {
        return res.sendFile(indexHtmlPath);
      }

      const origin = resolveRequestOrigin(req);
      if (!origin) {
        return res.type('html').send(cachedHtml);
      }

      const softwareMatch = req.path.match(/^\/software\/([a-zA-Z0-9_-]{1,128})\/?$/);
      if (softwareMatch) {
        const requestedId = softwareMatch[1];
        const redirects = await fetchSlugRedirects();
        const redirectTarget = redirects[requestedId];
        if (redirectTarget && redirectTarget !== requestedId) {
          return res.redirect(301, `/software/${encodeURIComponent(redirectTarget)}`);
        }
      }

      const softwareItem = softwareMatch ? await fetchPublicSoftwareMeta(softwareMatch[1]) : null;

      const cleanPath = req.path === '/' ? '/' : req.path.replace(/\/+$/, '');
      const platformParam =
        cleanPath === '/' && typeof req.query.platform === 'string' && req.query.platform
          ? `?platform=${encodeURIComponent(req.query.platform)}`
          : '';
      const canonicalUrl = `${origin}${cleanPath}${platformParam}`.replace(/["<>]/g, '');

      if (softwareItem) {
        const title = `${softwareItem.name} (${softwareItem.version}) — Toolpotro`;
        const desc = buildSeoDescription(softwareItem);
        const hasSoftwareThumb = Boolean(softwareItem.thumbnailUrl?.trim());
        const ogImageUrl = hasSoftwareThumb
          ? `${origin}/api/og-thumbnail/${encodeURIComponent(softwareItem.id)}`
          : `${origin}/og-preview.png`;

        const safeTitle = escapeHtmlAttr(title);
        const safeDesc = escapeHtmlAttr(desc);
        const safeAlt = escapeHtmlAttr(`${softwareItem.name} logo`);

        const reviewItemsForSeo = await loadAllReviewsCached(false).catch(() => []);
        const seoReviewStats = computeSoftwareReviewStats(reviewItemsForSeo, softwareItem.id);
        const schemaObj: Record<string, unknown> = {
          '@context': 'https://schema.org',
          '@type': 'SoftwareApplication',
          name: softwareItem.name,
          softwareVersion: softwareItem.version,
          operatingSystem: softwareItem.platform,
          applicationCategory:
            softwareItem.category === 'android'
              ? 'MobileApplication'
              : softwareItem.category === 'extension'
              ? 'BrowserApplication'
              : 'DesktopEnhancementApplication',
          fileSize: softwareItem.fileSize,
          description: softwareItem.tagline || softwareItem.description.slice(0, 200),
          image: ogImageUrl,
          url: canonicalUrl,
          offers: {
            '@type': 'Offer',
            price: String(softwareItem.price > 0 ? softwareItem.price : 0),
            priceCurrency: 'USD',
          },
          interactionStatistic: {
            '@type': 'InteractionCounter',
            interactionType: 'https://schema.org/DownloadAction',
            userInteractionCount: softwareItem.downloadsCount,
          },
        };
        if (seoReviewStats.ratingCount > 0) {
          schemaObj.aggregateRating = {
            '@type': 'AggregateRating',
            ratingValue: seoReviewStats.ratingAvg,
            reviewCount: seoReviewStats.ratingCount,
            bestRating: 5,
            worstRating: 1,
          };
          schemaObj.review = seoReviewStats.published.slice(0, 5).map((r) => ({
            '@type': 'Review',
            author: { '@type': 'Person', name: r.reviewerName },
            reviewRating: {
              '@type': 'Rating',
              ratingValue: r.rating,
              bestRating: 5,
              worstRating: 1,
            },
            reviewBody: r.comment,
          }));
        }
        const schemaJson = JSON.stringify(schemaObj).replace(/<\/script/gi, '<\\/script');

        // Semantic SSR content inside #root so Googlebot & AI crawlers read full details immediately; React replaces #root cleanly on load.
        const ssrFallbackHtml = `<main style="max-width:960px;margin:0 auto;padding:24px;font-family:sans-serif"><h1>${escapeHtmlAttr(
          softwareItem.name
        )} (${escapeHtmlAttr(softwareItem.version)})</h1><p>${escapeHtmlAttr(
          softwareItem.tagline
        )}</p><p>Platform: ${escapeHtmlAttr(softwareItem.platform)} (${escapeHtmlAttr(
          softwareItem.fileType
        )}) · Size: ${escapeHtmlAttr(
          softwareItem.fileSize
        )} · Downloads: ${softwareItem.downloadsCount}</p><p>${escapeHtmlAttr(
          softwareItem.description
        )}</p><a href="/">Back to Toolpotro Catalog</a></main>`;

        let html = cachedHtml
          .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
          .replace(
            /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
            `<meta name="description" content="${safeDesc}" />`
          )
          .replace(
            /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
            `<meta property="og:title" content="${safeTitle}" />`
          )
          .replace(
            /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
            `<meta property="og:description" content="${safeDesc}" />`
          )
          .replace(
            /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
            `<meta property="og:image" content="${ogImageUrl}" />`
          )
          .replace(
            /<meta\s+property="og:image:secure_url"\s+content="[^"]*"\s*\/?>/i,
            `<meta property="og:image:secure_url" content="${ogImageUrl}" />`
          )
          .replace(
            /<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/?>/i,
            `<meta property="og:image:alt" content="${safeAlt}" />`
          )
          .replace(
            /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
            `<meta name="twitter:title" content="${safeTitle}" />`
          )
          .replace(
            /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
            `<meta name="twitter:description" content="${safeDesc}" />`
          )
          .replace(
            /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
            `<meta name="twitter:image" content="${ogImageUrl}" />`
          )
          .replace(
            /<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/i,
            `<script type="application/ld+json">\n      ${schemaJson}\n    </script>`
          )
          .replace(
            '<div id="root"></div>',
            `<div id="root"></div>\n    <noscript>${ssrFallbackHtml}</noscript>`
          );

        if (hasSoftwareThumb) {
          html = html
            .replace(/<meta\s+property="og:image:type"\s+content="[^"]*"\s*\/?>\s*/i, '')
            .replace(/<meta\s+property="og:image:width"\s+content="[^"]*"\s*\/?>\s*/i, '')
            .replace(/<meta\s+property="og:image:height"\s+content="[^"]*"\s*\/?>\s*/i, '')
            .replace(
              /<meta\s+name="twitter:card"\s+content="[^"]*"\s*\/?>/i,
              `<meta name="twitter:card" content="summary" />`
            );
        }

        html = html.replace(
          '</head>',
          `  <meta property="og:url" content="${canonicalUrl}" />\n    <link rel="canonical" href="${canonicalUrl}" />\n  </head>`
        );

        return res.set('Cache-Control', 'no-cache').type('html').send(html);
      }

      const ogImageUrl = `${origin}/og-preview.png`;
      const [contact, activeList] = await Promise.all([
        fetchContactSettings(),
        fetchAllActiveSoftwareForSeo(),
      ]);

      const homeSchemaJson = JSON.stringify({
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'Organization',
            name: 'Toolpotro',
            url: origin,
            logo: `${origin}/favicon.png`,
            email: contact.contactEmail,
            ...(contact.facebookUrl ? { sameAs: [contact.facebookUrl] } : {}),
          },
          {
            '@type': 'WebSite',
            name: 'Toolpotro',
            url: origin,
            potentialAction: {
              '@type': 'SearchAction',
              target: `${origin}/?q={search_term_string}`,
              'query-input': 'required name=search_term_string',
            },
          },
          {
            '@type': 'FAQPage',
            mainEntity: [
              {
                '@type': 'Question',
                name: 'Are downloads on Toolpotro direct and free of bundled installers?',
                acceptedAnswer: {
                  '@type': 'Answer',
                  text: 'Yes. Every download button links directly to the published release file (.exe, .apk, .zip, or official store listing) without third-party download managers or redirect chains.',
                },
              },
              {
                '@type': 'Question',
                name: 'Which platforms and file formats are supported?',
                acceptedAnswer: {
                  '@type': 'Answer',
                  text: 'Toolpotro distributes Windows PC utilities (.exe / .zip), Android mobile applications (.apk), Chrome & Chromium browser extensions, macOS apps, and cross-platform developer tools.',
                },
              },
            ],
          },
        ],
      }).replace(/<\/script/gi, '<\\/script');

      const catalogLinksHtml = activeList
        .slice(0, 60)
        .map(
          (item) =>
            `<li><a href="/software/${encodeURIComponent(item.id)}">${escapeHtmlAttr(
              item.name
            )} (${escapeHtmlAttr(item.version)})</a> - ${escapeHtmlAttr(
              item.platform
            )} · ${escapeHtmlAttr(item.tagline)}</li>`
        )
        .join('');

      const homeSsrFallbackHtml = `<main style="max-width:960px;margin:0 auto;padding:24px;font-family:sans-serif"><h1>Toolpotro — Verified Software, Apps &amp; Browser Extensions</h1><p>Direct, verified distribution for Windows utilities (.exe, .zip), Android APKs (.apk), macOS apps, and browser extensions with installation guides.</p><ul>${catalogLinksHtml}</ul></main>`;

      const html = cachedHtml
        .replace(/content="\/og-preview\.png"/g, `content="${ogImageUrl}"`)
        .replace(/"image": "\/og-preview\.png"/g, `"image": "${ogImageUrl}"`)
        .replace(
          /<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/i,
          `<script type="application/ld+json">\n      ${homeSchemaJson}\n    </script>`
        )
        .replace(
          '<div id="root"></div>',
          `<div id="root"></div>\n    <noscript>${homeSsrFallbackHtml}</noscript>`
        )
        .replace(
          '</head>',
          `  <meta property="og:url" content="${canonicalUrl}" />\n    <link rel="canonical" href="${canonicalUrl}" />\n  </head>`
        );

      return res.set('Cache-Control', 'no-cache').type('html').send(html);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Toolpotro server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Toolpotro server:', err);
  process.exit(1);
});
