import type { ArchetypeId, GameMode, GeneratedComment } from './types.ts';

export type CommentPoolMap = Record<string, GeneratedComment[]>;

export const CASUAL_POOL_TARGET = 80;
export const DAILY_POOL_TARGET = 60;
export const MAX_POOL_SIZE_CASUAL = 160;
export const MAX_POOL_SIZE_DAILY = 120;

export function getPoolKey(mode: GameMode, archetypeId?: ArchetypeId): string {
  if (mode === 'daily' && archetypeId) {
    return `daily:${archetypeId}`;
  }
  return 'casual';
}

export function getPoolTargetSize(poolKey: string): number {
  return poolKey.startsWith('daily:') ? DAILY_POOL_TARGET : CASUAL_POOL_TARGET;
}

export function getMaxPoolSize(poolKey: string): number {
  return poolKey.startsWith('daily:') ? MAX_POOL_SIZE_DAILY : MAX_POOL_SIZE_CASUAL;
}

function normalizeCommentText(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Selects up to `count` unique comments from a pool, strongly preferring comments
 * not present in `excludeIds` or `excludeTexts`. If fewer unseen comments exist,
 * fills remaining slots with shuffled previously-seen items so gameplay NEVER stalls.
 */
export function selectBatchFromPool(
  pool: GeneratedComment[],
  count: number,
  options?: {
    excludeIds?: Iterable<string>;
    excludeTexts?: Iterable<string>;
    shuffle?: boolean;
  }
): {
  selected: GeneratedComment[];
  unseenRemaining: number;
} {
  if (pool.length === 0 || count <= 0) {
    return { selected: [], unseenRemaining: 0 };
  }

  const excludedIdSet = new Set(options?.excludeIds ?? []);
  const excludedTextSet = new Set<string>();
  if (options?.excludeTexts) {
    for (const t of options.excludeTexts) {
      excludedTextSet.add(normalizeCommentText(t));
    }
  }

  const unseen: GeneratedComment[] = [];
  const seen: GeneratedComment[] = [];

  for (const item of pool) {
    const norm = normalizeCommentText(item.comment);
    if (excludedIdSet.has(item.id) || excludedTextSet.has(norm)) {
      seen.push(item);
    } else {
      unseen.push(item);
    }
  }

  const orderedUnseen = options?.shuffle === false ? unseen : shuffleArray(unseen);
  const orderedSeen = options?.shuffle === false ? seen : shuffleArray(seen);

  const selected: GeneratedComment[] = [];
  const pickedTexts = new Set<string>();

  for (const candidate of [...orderedUnseen, ...orderedSeen]) {
    if (selected.length >= count) break;
    const norm = normalizeCommentText(candidate.comment);
    if (pickedTexts.has(norm)) continue;
    pickedTexts.add(norm);
    selected.push(candidate);
  }

  const unseenRemaining = Math.max(0, unseen.length - Math.min(unseen.length, selected.length));
  return { selected, unseenRemaining };
}

/**
 * Merges incoming verified comments into an existing pool, deduplicating by
 * normalized comment text and keeping newest additions within `maxSize`.
 */
export function mergeIntoPool(
  existing: GeneratedComment[],
  incoming: GeneratedComment[],
  maxSize: number
): GeneratedComment[] {
  const seenTexts = new Set<string>();
  const result: GeneratedComment[] = [];

  // Prefer newest incoming verified items first so the pool stays fresh
  for (const item of [...incoming, ...existing]) {
    if (!item || typeof item.comment !== 'string' || !item.comment.trim()) continue;
    const norm = normalizeCommentText(item.comment);
    if (seenTexts.has(norm)) continue;
    seenTexts.add(norm);
    result.push(item);
    if (result.length >= maxSize) break;
  }

  return result;
}

/**
 * Appends unseen incoming comments to the END of an active round batch without
 * shifting indices of comments the player has already seen or is currently reading.
 */
export function appendUniqueToBatch(
  existing: GeneratedComment[],
  incoming: GeneratedComment[],
  maxSize = 200
): GeneratedComment[] {
  const seenTexts = new Set(existing.map((item) => normalizeCommentText(item.comment)));
  const seenIds = new Set(existing.map((item) => item.id));
  const result = [...existing];

  for (const item of incoming) {
    if (result.length >= maxSize) break;
    if (!item || typeof item.comment !== 'string' || !item.comment.trim()) continue;
    const norm = normalizeCommentText(item.comment);
    if (seenIds.has(item.id) || seenTexts.has(norm)) continue;
    seenIds.add(item.id);
    seenTexts.add(norm);
    result.push(item);
  }

  return result;
}

export function needsPoolReplenishment(
  poolSize: number,
  targetSize: number,
  minRatio = 0.75
): boolean {
  return poolSize < Math.ceil(targetSize * minRatio);
}
