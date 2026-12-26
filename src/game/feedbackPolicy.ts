export const DAILY_FEEDBACK_LIMIT = 5;
export const MIN_FEEDBACK_CHARS = 1;
export const MAX_FEEDBACK_CHARS = 500;
export const MAX_AUTHOR_NAME_CHARS = 32;

/** Minimum elapsed watch time enforced by the server in preview/test mode (ms). */
export const AD_PREVIEW_DURATION_MS = 5000;
export const AD_PREVIEW_MIN_VERIFY_MS = 4500;

/** Sanity floor for live AdSense adViewed callback timing (ms). */
export const AD_LIVE_MIN_VERIFY_MS = 1000;

/** Maximum lifetime of a single-use ad session token (ms). */
export const AD_SESSION_TTL_MS = 5 * 60 * 1000;

/** Cooldown after starting or dismissing an ad session to protect against invalid traffic. */
export const AD_SESSION_COOLDOWN_MS = 3000;
export const AD_DISMISSED_COOLDOWN_MS = 8000;

export const ADSENSE_CLIENT_ID_PATTERN = /^ca-pub-\d{10,20}$/;

export type FeedbackAdStep =
  | 'idle'
  | 'gate'
  | 'watching'
  | 'submitting'
  | 'posted'
  | 'dismissed';

export type AdCompletionOutcome =
  | 'viewed'
  | 'dismissed'
  | 'unavailable'
  | 'error';

export interface FeedbackConfigResponse {
  dailyLimit: number;
  usedToday: number;
  remainingToday: number;
  dateKey: string;
  accountType: 'anonymous' | 'google' | 'guest';
  adsense: {
    enabled: boolean;
    clientId: string | null;
    adChannel: string | null;
    testMode: boolean;
    previewDurationMs: number;
  };
}

export interface FeedbackAdSessionResponse {
  adToken: string;
  issuedAt: number;
  expiresAt: number;
  minViewMs: number;
  mode: 'adsense' | 'preview';
  dailyLimit: number;
  usedToday: number;
  remainingToday: number;
  dateKey: string;
}

export function getUtcDateKey(nowMs: number = Date.now()): string {
  const date = new Date(nowMs);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidUtcDateKey(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function isValidAdSenseClientId(value: string | null | undefined): boolean {
  if (typeof value !== 'string') return false;
  return ADSENSE_CLIENT_ID_PATTERN.test(value.trim());
}

export function getRemainingFeedbackQuota(
  usedToday: number,
  dailyLimit: number = DAILY_FEEDBACK_LIMIT
): number {
  const safeUsed = Number.isFinite(usedToday) ? Math.max(0, Math.floor(usedToday)) : 0;
  return Math.max(0, dailyLimit - safeUsed);
}

export function canSubmitFeedbackToday(
  usedToday: number,
  dailyLimit: number = DAILY_FEEDBACK_LIMIT
): boolean {
  return getRemainingFeedbackQuota(usedToday, dailyLimit) > 0;
}

export function validateFeedbackDraft(rawMessage: string): {
  valid: boolean;
  trimmed: string;
  error: string | null;
} {
  if (typeof rawMessage !== 'string') {
    return { valid: false, trimmed: '', error: 'Feedback text is required.' };
  }
  const trimmed = rawMessage.trim();
  if (trimmed.length < MIN_FEEDBACK_CHARS) {
    return { valid: false, trimmed, error: 'Please write your feedback before submitting.' };
  }
  if (trimmed.length > MAX_FEEDBACK_CHARS) {
    return {
      valid: false,
      trimmed,
      error: `Feedback must be ${MAX_FEEDBACK_CHARS} characters or fewer.`,
    };
  }
  return { valid: true, trimmed, error: null };
}

export function getNextUtcResetLabel(nowMs: number = Date.now()): string {
  const now = new Date(nowMs);
  const nextMidnightUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0,
    0
  );
  const remainingMs = Math.max(0, nextMidnightUtc - nowMs);
  const totalMinutes = Math.ceil(remainingMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) {
    return `Resets in ${minutes}m`;
  }
  return `Resets in ${hours}h ${minutes}m`;
}

export function computeCooldownRemainingMs(
  lastAttemptAt: number | null | undefined,
  cooldownMs: number,
  nowMs: number = Date.now()
): number {
  if (!lastAttemptAt || !Number.isFinite(lastAttemptAt)) return 0;
  return Math.max(0, lastAttemptAt + cooldownMs - nowMs);
}

/**
 * Pure state transition helper for the feedback submission + rewarded ad gate.
 */
export function resolveAdOutcomeToStep(outcome: AdCompletionOutcome): FeedbackAdStep {
  if (outcome === 'viewed') return 'submitting';
  return 'dismissed';
}
