import { countCommentWords } from '../game/commentPolicy';
import {
  DEFAULT_ARCHETYPE_POINTS,
  MAX_COMMENT_WORDS,
  MIN_COMMENT_WORDS,
  createDefaultProfile,
} from '../game/constants';
import type {
  FeedbackAdSessionResponse,
  FeedbackConfigResponse,
} from '../game/feedbackPolicy';
import { sortFeedbackNewestFirst } from '../game/rules';
import type {
  ArchetypeId,
  CommentArchetypeKey,
  FeedbackEntry,
  GameMode,
  GeneratedComment,
  NegativityType,
  PlayerProfile,
} from '../game/types';

const PROFILE_STORAGE_KEY = 'muted_player_profile_v1';

export function loadLocalProfile(): PlayerProfile {
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return createDefaultProfile();
    const parsed = JSON.parse(raw);
    const archMap: Record<ArchetypeId, number> = { ...DEFAULT_ARCHETYPE_POINTS };
    if (parsed.archetypePoints && typeof parsed.archetypePoints === 'object') {
      for (const key of Object.keys(DEFAULT_ARCHETYPE_POINTS) as ArchetypeId[]) {
        const val = Number(parsed.archetypePoints[key]);
        archMap[key] = Number.isFinite(val) && val >= 0 ? val : 0;
      }
    }
    return {
      username:
        typeof parsed.username === 'string' && parsed.username.trim()
          ? parsed.username.trim().slice(0, 32)
          : 'Unbothered Player',
      casualPoints: Math.max(0, Number(parsed.casualPoints) || 0),
      dailyPoints: Math.max(0, Number(parsed.dailyPoints) || 0),
      archetypePoints: archMap,
      lastDailyPlayedDate:
        typeof parsed.lastDailyPlayedDate === 'string' ? parsed.lastDailyPlayedDate : '',
      selectedAvatarId:
        typeof parsed.selectedAvatarId === 'string' ? parsed.selectedAvatarId : '',
      selectedMarginId:
        typeof parsed.selectedMarginId === 'string' ? parsed.selectedMarginId : '',
    };
  } catch {
    return createDefaultProfile();
  }
}

export function saveLocalProfile(profile: PlayerProfile): void {
  try {
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota issues
  }
}

const BATCH_CACHE_PREFIX = 'muted_batch_cache_v4:';

export function loadCachedCommentBatch(poolKey: string): GeneratedComment[] {
  try {
    const raw = window.localStorage.getItem(`${BATCH_CACHE_PREFIX}${poolKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is GeneratedComment => {
      if (
        !item ||
        typeof item !== 'object' ||
        typeof item.id !== 'string' ||
        typeof item.comment !== 'string' ||
        typeof item.category !== 'string'
      ) {
        return false;
      }
      const words = countCommentWords(item.comment);
      return words >= MIN_COMMENT_WORDS && words <= MAX_COMMENT_WORDS;
    });
  } catch {
    return [];
  }
}

export function saveCachedCommentBatch(poolKey: string, items: GeneratedComment[]): void {
  if (!Array.isArray(items) || items.length === 0) return;
  try {
    window.localStorage.setItem(
      `${BATCH_CACHE_PREFIX}${poolKey}`,
      JSON.stringify(items.slice(0, 60))
    );
  } catch {
    // Ignore storage quota issues
  }
}

export async function fetchCommentBatch(params: {
  mode: GameMode;
  archetypeId?: ArchetypeId;
  count: number;
  excludeIds?: string[];
  excludeTexts?: string[];
  signal?: AbortSignal;
}): Promise<GeneratedComment[]> {
  const res = await fetch('/api/comments/batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: params.signal,
    body: JSON.stringify({
      mode: params.mode,
      archetypeId: params.archetypeId,
      count: params.count,
      excludeIds: params.excludeIds,
      excludeTexts: params.excludeTexts,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Could not generate comments right now.');
  }
  return Array.isArray(data.items) ? data.items : [];
}

export async function explainMistakes(
  mistakes: {
    id: string;
    comment: string;
    chosenCategory: string;
    correctCategory: string;
    negativity_type?: NegativityType[];
    target?: string;
    primary_tactic?: string;
    archetype?: CommentArchetypeKey;
    context?: string;
    evidence?: string;
  }[]
): Promise<{ id: string; why: string; similarExample: string }[]> {
  if (mistakes.length === 0) return [];
  const res = await fetch('/api/comments/explain', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mistakes }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Could not load personalized reflections.');
  }
  return Array.isArray(data.items) ? data.items : [];
}

function buildAuthHeaders(idToken?: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'MutedClient',
  };
  if (idToken && idToken.trim()) {
    headers.Authorization = `Bearer ${idToken.trim()}`;
  }
  return headers;
}

export async function fetchServerFeedback(): Promise<FeedbackEntry[]> {
  const res = await fetch('/api/feedback', {
    credentials: 'same-origin',
    cache: 'no-store',
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Could not load feedback.');
  }
  const items = Array.isArray(data.items) ? data.items : [];
  return sortFeedbackNewestFirst(items);
}

export async function fetchFeedbackConfig(
  idToken?: string | null
): Promise<FeedbackConfigResponse> {
  const headers: Record<string, string> = { 'X-Requested-With': 'MutedClient' };
  if (idToken && idToken.trim()) {
    headers.Authorization = `Bearer ${idToken.trim()}`;
  }
  const res = await fetch('/api/feedback/config', {
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Could not load feedback settings.');
  }
  return data as FeedbackConfigResponse;
}

export async function startFeedbackAdSession(params: {
  authorName: string;
  message: string;
  idToken?: string | null;
}): Promise<FeedbackAdSessionResponse> {
  const res = await fetch('/api/feedback/ad-session', {
    method: 'POST',
    credentials: 'same-origin',
    headers: buildAuthHeaders(params.idToken),
    body: JSON.stringify({
      authorName: params.authorName,
      message: params.message,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Could not start the ad right now.');
  }
  return data as FeedbackAdSessionResponse;
}

export async function notifyFeedbackAdDismissed(params: {
  adToken: string;
  idToken?: string | null;
}): Promise<void> {
  try {
    await fetch('/api/feedback/ad-dismissed', {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildAuthHeaders(params.idToken),
      body: JSON.stringify({ adToken: params.adToken }),
    });
  } catch {
    // Non-blocking notification
  }
}

export async function postServerFeedback(params: {
  authorName: string;
  message: string;
  adToken: string;
  adCompletionStatus: 'viewed';
  idToken?: string | null;
}): Promise<{
  item: FeedbackEntry;
  quota: { dailyLimit: number; usedToday: number; remainingToday: number; dateKey: string };
}> {
  const res = await fetch('/api/feedback', {
    method: 'POST',
    credentials: 'same-origin',
    headers: buildAuthHeaders(params.idToken),
    body: JSON.stringify({
      authorName: params.authorName,
      message: params.message,
      adToken: params.adToken,
      adCompletionStatus: params.adCompletionStatus,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Could not submit feedback.');
  }
  return {
    item: data.item as FeedbackEntry,
    quota: data.quota,
  };
}

