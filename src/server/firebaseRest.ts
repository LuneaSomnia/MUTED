import crypto from 'node:crypto';
import { DEFAULT_ARCHETYPE_POINTS, createDefaultProfile } from '../game/constants.ts';
import {
  type CollectibleUnlockRecord,
  getUnlockedAvatarIds,
  getUnlockedMarginIds,
  isSafeFirestoreId,
  normalizePlayerProfile,
  sanitizePoints,
} from '../game/playerSync.ts';
import type { ArchetypeId, FeedbackEntry, GameMode, PlayerProfile } from '../game/types.ts';

export interface ServerFirebaseConfig {
  apiKey: string;
  projectId: string;
  databaseId: string;
  authDomain: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId: string;
}

export interface AnonymousAuthSession {
  uid: string;
  idToken: string;
  refreshToken: string;
  expiresInSec: number;
}

export class FirebaseRestError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code: string = 'FIREBASE_ERROR') {
    super(message);
    this.name = 'FirebaseRestError';
    this.status = status;
    this.code = code;
  }
}

export const SESSION_COOKIE_NAME = 'muted_fb_rt';
const SESSION_COOKIE_MAX_AGE_SEC = 60 * 60 * 24 * 365; // 1 year device persistence
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32);

export function getServerFirebaseConfig(): ServerFirebaseConfig {
  return {
    // Strictly server-side secret from Settings -> Secrets (never prefixed with VITE_).
    apiKey: (process.env.FIREBASE_API_KEY || '').trim(),
    projectId: (process.env.FIREBASE_PROJECT_ID || 'muted-6c19e').trim(),
    databaseId: (process.env.FIREBASE_DATABASE_ID || '(default)').trim() || '(default)',
    authDomain: (process.env.FIREBASE_AUTH_DOMAIN || 'muted-6c19e.firebaseapp.com').trim(),
    storageBucket: (process.env.FIREBASE_STORAGE_BUCKET || 'muted-6c19e.firebasestorage.app').trim(),
    messagingSenderId: (process.env.FIREBASE_MESSAGING_SENDER_ID || '822503446694').trim(),
    appId: (process.env.FIREBASE_APP_ID || '1:822503446694:web:1c7bc717eb43d32a91bc67').trim(),
    measurementId: (process.env.FIREBASE_MEASUREMENT_ID || 'G-CXQ8GEWKK2').trim(),
  };
}

export function isServerFirebaseConfigured(): boolean {
  const cfg = getServerFirebaseConfig();
  return cfg.apiKey.length >= 16 && cfg.apiKey !== 'xxx' && cfg.projectId.length > 0;
}

function getCookieEncryptionKey(): Buffer {
  const explicit = (process.env.FIREBASE_SESSION_SECRET || '').trim();
  if (explicit) {
    return crypto.createHash('sha256').update(`muted-cookie-key:v1:${explicit}`).digest();
  }
  const apiKey = getServerFirebaseConfig().apiKey;
  if (apiKey && apiKey !== 'xxx') {
    return crypto.createHash('sha256').update(`muted-cookie-key:v1:${apiKey}`).digest();
  }
  return EPHEMERAL_SESSION_SECRET;
}

/**
 * Encrypts a Firebase refresh token with AES-256-GCM before placing it in an HttpOnly cookie.
 */
export function sealRefreshToken(refreshToken: string, keyOverride?: Buffer): string {
  const key = keyOverride ?? getCookieEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(refreshToken, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${authTag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function unsealRefreshToken(sealed: string, keyOverride?: Buffer): string | null {
  if (typeof sealed !== 'string') return null;
  const parts = sealed.split('.');
  if (parts.length !== 3) return null;
  try {
    const key = keyOverride ?? getCookieEncryptionKey();
    const iv = Buffer.from(parts[0], 'base64url');
    const authTag = Buffer.from(parts[1], 'base64url');
    const encrypted = Buffer.from(parts[2], 'base64url');
    if (iv.length !== 12 || authTag.length !== 16 || encrypted.length === 0) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    const token = decrypted.toString('utf8');
    return token.length > 0 ? token : null;
  } catch {
    return null;
  }
}

export function parseCookieHeader(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  const pairs = header.split(';');
  for (const pair of pairs) {
    const eq = pair.indexOf('=');
    if (eq <= 0) continue;
    const name = pair.slice(0, eq).trim();
    const val = pair.slice(eq + 1).trim();
    if (name) {
      out[name] = decodeURIComponent(val);
    }
  }
  return out;
}

export function buildSessionCookieHeader(
  sealedToken: string,
  options: { secure: boolean; maxAgeSec?: number }
): string {
  const maxAge = options.maxAgeSec ?? SESSION_COOKIE_MAX_AGE_SEC;
  const encoded = encodeURIComponent(sealedToken);
  if (options.secure) {
    return `${SESSION_COOKIE_NAME}=${encoded}; Path=/api; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=None; Partitioned`;
  }
  return `${SESSION_COOKIE_NAME}=${encoded}; Path=/api; Max-Age=${maxAge}; HttpOnly; SameSite=Lax`;
}

export function buildClearSessionCookieHeader(options: { secure: boolean }): string {
  return buildSessionCookieHeader('', { secure: options.secure, maxAgeSec: 0 });
}

// --- Firestore REST Value Conversion ---

export type FirestoreRestValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { stringValue: string }
  | { arrayValue: { values?: FirestoreRestValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreRestValue> } };

export function toFirestoreValue(value: unknown): FirestoreRestValue {
  if (value === null || value === undefined) {
    return { nullValue: null };
  }
  if (value instanceof Date) {
    return { timestampValue: value.toISOString() };
  }
  if (typeof value === 'boolean') {
    return { booleanValue: value };
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return { doubleValue: 0 };
    if (Number.isInteger(value)) return { integerValue: String(value) };
    return { doubleValue: value };
  }
  if (typeof value === 'string') {
    return { stringValue: value };
  }
  if (Array.isArray(value)) {
    return { arrayValue: { values: value.map((item) => toFirestoreValue(item)) } };
  }
  if (typeof value === 'object') {
    const fields: Record<string, FirestoreRestValue> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = toFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(value) };
}

export function fromFirestoreValue(value: FirestoreRestValue | undefined): unknown {
  if (!value) return undefined;
  if ('nullValue' in value) return null;
  if ('booleanValue' in value) return value.booleanValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('timestampValue' in value) return Date.parse(value.timestampValue) || 0;
  if ('stringValue' in value) return value.stringValue;
  if ('arrayValue' in value) {
    return (value.arrayValue.values ?? []).map((item) => fromFirestoreValue(item));
  }
  if ('mapValue' in value) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value.mapValue.fields ?? {})) {
      out[k] = fromFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

export function toFirestoreFields(obj: Record<string, unknown>): Record<string, FirestoreRestValue> {
  const fields: Record<string, FirestoreRestValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      fields[k] = toFirestoreValue(v);
    }
  }
  return fields;
}

export function fromFirestoreFields(
  fields: Record<string, FirestoreRestValue> | undefined
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!fields) return out;
  for (const [k, v] of Object.entries(fields)) {
    out[k] = fromFirestoreValue(v);
  }
  return out;
}

function getFirestoreRoot(cfg: ServerFirebaseConfig): string {
  return `projects/${encodeURIComponent(cfg.projectId)}/databases/${encodeURIComponent(cfg.databaseId)}/documents`;
}

function getFirestoreDocUrl(cfg: ServerFirebaseConfig, relativePath: string): string {
  return `https://firestore.googleapis.com/v1/${getFirestoreRoot(cfg)}/${relativePath}`;
}

function getFirestoreDocName(cfg: ServerFirebaseConfig, relativePath: string): string {
  return `projects/${cfg.projectId}/databases/${cfg.databaseId}/documents/${relativePath}`;
}

function serverTimestampTransforms(fieldPaths: string[]) {
  return fieldPaths.map((fieldPath) => ({
    fieldPath,
    setToServerValue: 'REQUEST_TIME',
  }));
}

async function parseFirebaseJson(resp: Response): Promise<Record<string, unknown>> {
  const text = await resp.text();
  if (!text) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { raw: text };
  }
}

function extractFirebaseErrorMessage(data: Record<string, unknown>, fallback: string): {
  message: string;
  code: string;
} {
  const errObj = data.error as { message?: string; status?: string } | undefined;
  if (errObj && typeof errObj === 'object') {
    return {
      message: typeof errObj.message === 'string' ? errObj.message : fallback,
      code: typeof errObj.status === 'string' ? errObj.status : 'FIREBASE_ERROR',
    };
  }
  return { message: fallback, code: 'FIREBASE_ERROR' };
}

// --- Firebase Auth REST API (Anonymous Auth) ---

export async function signInAnonymouslyRest(
  cfg: ServerFirebaseConfig = getServerFirebaseConfig()
): Promise<AnonymousAuthSession> {
  const url = `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(cfg.apiKey)}`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ returnSecureToken: true }),
  });
  const data = await parseFirebaseJson(resp);
  if (!resp.ok) {
    const err = extractFirebaseErrorMessage(data, 'Anonymous sign-in failed.');
    throw new FirebaseRestError(err.message, resp.status, err.code);
  }
  const uid = typeof data.localId === 'string' ? data.localId : '';
  const idToken = typeof data.idToken === 'string' ? data.idToken : '';
  const refreshToken = typeof data.refreshToken === 'string' ? data.refreshToken : '';
  const expiresInSec = Number(data.expiresIn) || 3600;
  if (!uid || !idToken || !refreshToken || !isSafeFirestoreId(uid)) {
    throw new FirebaseRestError('Incomplete anonymous auth response.', 502, 'BAD_AUTH_RESPONSE');
  }
  return { uid, idToken, refreshToken, expiresInSec };
}

export async function refreshAnonymousTokenRest(
  refreshToken: string,
  cfg: ServerFirebaseConfig = getServerFirebaseConfig()
): Promise<AnonymousAuthSession> {
  const url = `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(cfg.apiKey)}`;
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
  });
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const data = await parseFirebaseJson(resp);
  if (!resp.ok) {
    const err = extractFirebaseErrorMessage(data, 'Session refresh failed.');
    throw new FirebaseRestError(err.message, resp.status, err.code);
  }
  const uid = typeof data.user_id === 'string' ? data.user_id : '';
  const idToken = typeof data.id_token === 'string' ? data.id_token : '';
  const nextRefresh = typeof data.refresh_token === 'string' ? data.refresh_token : refreshToken;
  const expiresInSec = Number(data.expires_in) || 3600;
  if (!uid || !idToken || !isSafeFirestoreId(uid)) {
    throw new FirebaseRestError('Invalid refreshed auth session.', 401, 'INVALID_REFRESH');
  }
  return { uid, idToken, refreshToken: nextRefresh, expiresInSec };
}

// --- Cloud Firestore REST API (runs natively as the player's Anonymous UID) ---

function buildProfileFields(uid: string, profile: PlayerProfile): Record<string, FirestoreRestValue> {
  const safe = normalizePlayerProfile(profile);
  const archMap: Record<ArchetypeId, number> = { ...DEFAULT_ARCHETYPE_POINTS };
  for (const key of Object.keys(DEFAULT_ARCHETYPE_POINTS) as ArchetypeId[]) {
    archMap[key] = sanitizePoints(safe.archetypePoints[key]);
  }
  return toFirestoreFields({
    uid,
    username: safe.username,
    casualPoints: safe.casualPoints,
    dailyPoints: safe.dailyPoints,
    archetypePoints: archMap,
    lastDailyPlayedDate: safe.lastDailyPlayedDate,
    selectedAvatarId: safe.selectedAvatarId,
    selectedMarginId: safe.selectedMarginId,
    unlockedAvatarIds: getUnlockedAvatarIds(safe),
    unlockedMarginIds: getUnlockedMarginIds(safe),
  });
}

function parseProfileDocument(fields: Record<string, FirestoreRestValue> | undefined): PlayerProfile {
  const data = fromFirestoreFields(fields);
  return normalizePlayerProfile({
    username: typeof data.username === 'string' ? data.username : undefined,
    casualPoints: Number(data.casualPoints) || 0,
    dailyPoints: Number(data.dailyPoints) || 0,
    archetypePoints:
      data.archetypePoints && typeof data.archetypePoints === 'object'
        ? (data.archetypePoints as Record<ArchetypeId, number>)
        : undefined,
    lastDailyPlayedDate:
      typeof data.lastDailyPlayedDate === 'string' ? data.lastDailyPlayedDate : '',
    selectedAvatarId: typeof data.selectedAvatarId === 'string' ? data.selectedAvatarId : '',
    selectedMarginId: typeof data.selectedMarginId === 'string' ? data.selectedMarginId : '',
  });
}

export async function getFirestoreProfileRest(
  session: AnonymousAuthSession,
  cfg: ServerFirebaseConfig = getServerFirebaseConfig()
): Promise<PlayerProfile | null> {
  const url = getFirestoreDocUrl(cfg, `users/${encodeURIComponent(session.uid)}`);
  const resp = await fetch(url, {
    method: 'GET',
    headers: { Authorization: `Bearer ${session.idToken}` },
  });
  if (resp.status === 404) return null;
  const data = await parseFirebaseJson(resp);
  if (!resp.ok) {
    const err = extractFirebaseErrorMessage(data, 'Could not load player profile.');
    throw new FirebaseRestError(err.message, resp.status, err.code);
  }
  return parseProfileDocument(data.fields as Record<string, FirestoreRestValue> | undefined);
}

export async function createFirestoreProfileRest(
  session: AnonymousAuthSession,
  profile: PlayerProfile = createDefaultProfile(),
  cfg: ServerFirebaseConfig = getServerFirebaseConfig()
): Promise<PlayerProfile> {
  const safe = normalizePlayerProfile(profile);
  const url = `https://firestore.googleapis.com/v1/${getFirestoreRoot(cfg)}:commit`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      writes: [
        {
          update: {
            name: getFirestoreDocName(cfg, `users/${session.uid}`),
            fields: buildProfileFields(session.uid, safe),
          },
          updateTransforms: serverTimestampTransforms(['createdAt', 'updatedAt']),
          currentDocument: { exists: false },
        },
      ],
    }),
  });
  const data = await parseFirebaseJson(resp);
  if (!resp.ok) {
    const err = extractFirebaseErrorMessage(data, 'Could not create player profile.');
    throw new FirebaseRestError(err.message, resp.status, err.code);
  }
  return safe;
}

export async function updateFirestoreProfileRest(
  session: AnonymousAuthSession,
  profile: PlayerProfile,
  extraWrites: Array<Record<string, unknown>> = [],
  cfg: ServerFirebaseConfig = getServerFirebaseConfig()
): Promise<PlayerProfile> {
  const safe = normalizePlayerProfile(profile);
  const url = `https://firestore.googleapis.com/v1/${getFirestoreRoot(cfg)}:commit`;
  const updateFields = [
    'username',
    'casualPoints',
    'dailyPoints',
    'archetypePoints',
    'lastDailyPlayedDate',
    'selectedAvatarId',
    'selectedMarginId',
    'unlockedAvatarIds',
    'unlockedMarginIds',
  ];
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      writes: [
        {
          update: {
            name: getFirestoreDocName(cfg, `users/${session.uid}`),
            fields: buildProfileFields(session.uid, safe),
          },
          updateMask: { fieldPaths: updateFields },
          updateTransforms: serverTimestampTransforms(['updatedAt']),
          currentDocument: { exists: true },
        },
        ...extraWrites,
      ],
    }),
  });
  const data = await parseFirebaseJson(resp);
  if (!resp.ok) {
    const err = extractFirebaseErrorMessage(data, 'Could not save player profile.');
    throw new FirebaseRestError(err.message, resp.status, err.code);
  }
  return safe;
}

export function buildMatchWriteOp(
  cfg: ServerFirebaseConfig,
  uid: string,
  match: {
    matchId: string;
    mode: GameMode;
    archetypeId: ArchetypeId | null;
    totalPoints: number;
    classifiedCount: number;
    correctCount: number;
    countedForDaily: boolean;
  }
): Record<string, unknown> {
  return {
    update: {
      name: getFirestoreDocName(cfg, `users/${uid}/matches/${match.matchId}`),
      fields: toFirestoreFields({
        matchId: match.matchId,
        uid,
        mode: match.mode,
        archetypeId: match.archetypeId ?? '',
        totalPoints: sanitizePoints(match.totalPoints),
        classifiedCount: Math.max(0, Math.min(1000, Math.floor(match.classifiedCount))),
        correctCount: Math.max(0, Math.min(1000, Math.floor(match.correctCount))),
        countedForDaily: Boolean(match.countedForDaily),
      }),
    },
    updateTransforms: serverTimestampTransforms(['createdAt']),
    currentDocument: { exists: false },
  };
}

export function buildUnlockWriteOp(
  cfg: ServerFirebaseConfig,
  uid: string,
  item: CollectibleUnlockRecord
): Record<string, unknown> {
  return {
    update: {
      name: getFirestoreDocName(cfg, `users/${uid}/unlocks/${item.itemId}`),
      fields: toFirestoreFields({
        itemId: item.itemId,
        uid,
        type: item.type,
        name: item.name.slice(0, 64),
        tier: item.tier,
        requiredPoints: item.requiredPoints,
      }),
    },
    updateTransforms: serverTimestampTransforms(['unlockedAt']),
    currentDocument: { exists: false },
  };
}

export async function saveCollectibleUnlockRest(
  session: AnonymousAuthSession,
  item: CollectibleUnlockRecord,
  cfg: ServerFirebaseConfig = getServerFirebaseConfig()
): Promise<void> {
  if (!isSafeFirestoreId(item.itemId)) {
    throw new FirebaseRestError('Invalid collectible item ID.', 400, 'INVALID_ID');
  }
  const url = `https://firestore.googleapis.com/v1/${getFirestoreRoot(cfg)}:commit`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      writes: [buildUnlockWriteOp(cfg, session.uid, item)],
    }),
  });
  if (resp.status === 409) return; // Already unlocked & persisted
  const data = await parseFirebaseJson(resp);
  if (!resp.ok) {
    const err = extractFirebaseErrorMessage(data, 'Could not persist collectible unlock.');
    if (err.code === 'ALREADY_EXISTS' || err.code === 'FAILED_PRECONDITION') return;
    throw new FirebaseRestError(err.message, resp.status, err.code);
  }
}

export async function listFirestoreUnlocksRest(
  session: AnonymousAuthSession,
  cfg: ServerFirebaseConfig = getServerFirebaseConfig()
): Promise<string[]> {
  const url = `${getFirestoreDocUrl(cfg, `users/${encodeURIComponent(session.uid)}/unlocks`)}?pageSize=50`;
  const resp = await fetch(url, {
    method: 'GET',
    headers: { Authorization: `Bearer ${session.idToken}` },
  });
  if (resp.status === 404) return [];
  const data = await parseFirebaseJson(resp);
  if (!resp.ok) {
    const err = extractFirebaseErrorMessage(data, 'Could not load unlocked collectibles.');
    throw new FirebaseRestError(err.message, resp.status, err.code);
  }
  const docs = Array.isArray(data.documents) ? data.documents : [];
  return docs
    .map((d) => {
      const fields = (d as { fields?: Record<string, FirestoreRestValue> }).fields;
      const itemId = fromFirestoreValue(fields?.itemId);
      return typeof itemId === 'string' ? itemId : '';
    })
    .filter(Boolean);
}

// --- Feedback Quota & Public Feedback Wall via Firestore REST ---

export async function getFirestoreFeedbackQuotaRest(
  session: AnonymousAuthSession,
  dateKey: string,
  cfg: ServerFirebaseConfig = getServerFirebaseConfig()
): Promise<number> {
  const url = getFirestoreDocUrl(
    cfg,
    `users/${encodeURIComponent(session.uid)}/feedbackQuota/${encodeURIComponent(dateKey)}`
  );
  const resp = await fetch(url, {
    method: 'GET',
    headers: { Authorization: `Bearer ${session.idToken}` },
  });
  if (resp.status === 404) return 0;
  const data = await parseFirebaseJson(resp);
  if (!resp.ok) {
    const err = extractFirebaseErrorMessage(data, 'Could not load daily feedback quota.');
    throw new FirebaseRestError(err.message, resp.status, err.code);
  }
  const parsed = fromFirestoreFields(data.fields as Record<string, FirestoreRestValue> | undefined);
  const count = Number(parsed.count);
  return Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
}

export async function commitFirestoreFeedbackWithQuotaRest(
  session: AnonymousAuthSession,
  params: {
    feedbackId: string;
    authorName: string;
    message: string;
    dateKey: string;
    dailyLimit: number;
  },
  cfg: ServerFirebaseConfig = getServerFirebaseConfig()
): Promise<{ usedToday: number; createdAtMs: number }> {
  const currentCount = await getFirestoreFeedbackQuotaRest(session, params.dateKey, cfg);
  if (currentCount >= params.dailyLimit) {
    throw new FirebaseRestError(
      `Daily limit reached. You can submit up to ${params.dailyLimit} feedback reviews per day.`,
      429,
      'DAILY_LIMIT_REACHED'
    );
  }
  const nextCount = currentCount + 1;
  const quotaName = getFirestoreDocName(
    cfg,
    `users/${session.uid}/feedbackQuota/${params.dateKey}`
  );
  const feedbackName = getFirestoreDocName(cfg, `feedback/${params.feedbackId}`);

  const quotaWrite: Record<string, unknown> =
    currentCount === 0
      ? {
          update: {
            name: quotaName,
            fields: toFirestoreFields({
              dateKey: params.dateKey,
              count: 1,
            }),
          },
          updateTransforms: serverTimestampTransforms(['updatedAt']),
          currentDocument: { exists: false },
        }
      : {
          update: {
            name: quotaName,
            fields: toFirestoreFields({
              dateKey: params.dateKey,
              count: nextCount,
            }),
          },
          updateMask: { fieldPaths: ['count'] },
          updateTransforms: serverTimestampTransforms(['updatedAt']),
          currentDocument: { exists: true },
        };

  const feedbackWrite: Record<string, unknown> = {
    update: {
      name: feedbackName,
      fields: toFirestoreFields({
        authorUid: session.uid,
        authorName: params.authorName,
        message: params.message,
        isPublic: true,
        dateKey: params.dateKey,
      }),
    },
    updateTransforms: serverTimestampTransforms(['createdAt']),
    currentDocument: { exists: false },
  };

  const url = `https://firestore.googleapis.com/v1/${getFirestoreRoot(cfg)}:commit`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ writes: [quotaWrite, feedbackWrite] }),
  });
  const data = await parseFirebaseJson(resp);
  if (!resp.ok) {
    const err = extractFirebaseErrorMessage(data, 'Could not publish feedback.');
    if (err.code === 'ALREADY_EXISTS' || err.code === 'FAILED_PRECONDITION') {
      throw new FirebaseRestError(
        'Feedback submission conflicted with a concurrent request. Please retry.',
        409,
        err.code
      );
    }
    throw new FirebaseRestError(err.message, resp.status, err.code);
  }
  return { usedToday: nextCount, createdAtMs: Date.now() };
}

export async function listPublicFeedbackRest(
  idToken?: string,
  cfg: ServerFirebaseConfig = getServerFirebaseConfig()
): Promise<FeedbackEntry[]> {
  const url = `https://firestore.googleapis.com/v1/${getFirestoreRoot(cfg)}:runQuery`;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (idToken) {
    headers.Authorization = `Bearer ${idToken}`;
  }
  // Single equality filter on isPublic satisfies `allow list: if existing().isPublic == true`
  // without requiring a manual composite index; results are sorted newest-first below.
  const resp = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'feedback' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'isPublic' },
            op: 'EQUAL',
            value: { booleanValue: true },
          },
        },
        limit: 100,
      },
    }),
  });
  const text = await resp.text();
  if (!resp.ok) {
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      // ignore
    }
    const err = extractFirebaseErrorMessage(parsed, 'Could not load public feedback.');
    throw new FirebaseRestError(err.message, resp.status, err.code);
  }
  let rows: unknown[] = [];
  try {
    const parsed = JSON.parse(text);
    rows = Array.isArray(parsed) ? parsed : [];
  } catch {
    rows = [];
  }
  const entries: FeedbackEntry[] = [];
  for (const row of rows) {
    const docObj = (row as { document?: { name?: string; fields?: Record<string, FirestoreRestValue> } })
      .document;
    if (!docObj?.name || !docObj.fields) continue;
    const fields = fromFirestoreFields(docObj.fields);
    const id = docObj.name.split('/').pop() || '';
    const message = typeof fields.message === 'string' ? fields.message : '';
    if (!id || !message) continue;
    entries.push({
      id,
      authorName: typeof fields.authorName === 'string' ? fields.authorName : 'Player',
      message,
      createdAt: Number(fields.createdAt) || Date.now(),
    });
  }
  return entries.sort((a, b) => b.createdAt - a.createdAt);
}
