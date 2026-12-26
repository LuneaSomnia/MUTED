import { ARCHETYPES, CASUAL_MARGINS, DEFAULT_ARCHETYPE_POINTS } from './constants.ts';
import type { ArchetypeId, PlayerProfile, TierName } from './types.ts';

export type CollectibleType = 'avatar' | 'margin';

export interface CollectibleUnlockRecord {
  itemId: string;
  type: CollectibleType;
  name: string;
  tier: TierName;
  requiredPoints: number;
}

export interface PlayerCustomizationPatch {
  username?: string;
  selectedAvatarId?: string;
  selectedMarginId?: string;
}

const FIRESTORE_ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;

export function isSafeFirestoreId(value: string): boolean {
  return (
    typeof value === 'string' &&
    value.length >= 1 &&
    value.length <= 128 &&
    FIRESTORE_ID_PATTERN.test(value)
  );
}

export function sanitizePoints(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(1_000_000, Math.round(num * 10) / 10);
}

export function normalizePlayerProfile(raw: Partial<PlayerProfile> | null | undefined): PlayerProfile {
  const archMap: Record<ArchetypeId, number> = { ...DEFAULT_ARCHETYPE_POINTS };
  if (raw?.archetypePoints && typeof raw.archetypePoints === 'object') {
    for (const key of Object.keys(DEFAULT_ARCHETYPE_POINTS) as ArchetypeId[]) {
      archMap[key] = sanitizePoints((raw.archetypePoints as Record<string, unknown>)[key]);
    }
  }
  const cleanName =
    typeof raw?.username === 'string' && raw.username.trim().length > 0
      ? raw.username.trim().slice(0, 32)
      : 'Unbothered Player';

  return {
    username: cleanName,
    casualPoints: sanitizePoints(raw?.casualPoints),
    dailyPoints: sanitizePoints(raw?.dailyPoints),
    archetypePoints: archMap,
    lastDailyPlayedDate:
      typeof raw?.lastDailyPlayedDate === 'string' ? raw.lastDailyPlayedDate.trim().slice(0, 16) : '',
    selectedAvatarId:
      typeof raw?.selectedAvatarId === 'string' ? raw.selectedAvatarId.trim().slice(0, 64) : '',
    selectedMarginId:
      typeof raw?.selectedMarginId === 'string' ? raw.selectedMarginId.trim().slice(0, 64) : '',
  };
}

/**
 * Returns every collectible (Counter-Persona avatar card at 200 pts and
 * General Play margin border at 50/100/150/200 pts) currently unlocked.
 */
export function computeUnlockedCollectibles(profile: PlayerProfile): CollectibleUnlockRecord[] {
  const unlocked: CollectibleUnlockRecord[] = [];

  for (const arch of ARCHETYPES) {
    const pts = sanitizePoints(profile.archetypePoints[arch.id] ?? 0);
    if (pts >= 200) {
      unlocked.push({
        itemId: `avatar_${arch.counterPersona.id}`,
        type: 'avatar',
        name: arch.counterPersona.name,
        tier: 'Expert',
        requiredPoints: 200,
      });
    }
  }

  const casualPts = sanitizePoints(profile.casualPoints);
  for (const margin of CASUAL_MARGINS) {
    if (casualPts >= margin.requiredPoints) {
      unlocked.push({
        itemId: margin.id,
        type: 'margin',
        name: margin.name,
        tier: margin.tier,
        requiredPoints: margin.requiredPoints,
      });
    }
  }

  return unlocked;
}

export function getUnlockedAvatarIds(profile: PlayerProfile): string[] {
  return ARCHETYPES.filter((arch) => sanitizePoints(profile.archetypePoints[arch.id] ?? 0) >= 200)
    .map((arch) => arch.counterPersona.id);
}

export function getUnlockedMarginIds(profile: PlayerProfile): string[] {
  const casualPts = sanitizePoints(profile.casualPoints);
  return CASUAL_MARGINS.filter((m) => casualPts >= m.requiredPoints).map((m) => m.id);
}

/**
 * Computes collectibles that transitioned from locked to unlocked between two profiles.
 */
export function diffNewlyUnlockedCollectibles(
  previous: PlayerProfile,
  next: PlayerProfile
): CollectibleUnlockRecord[] {
  const prevIds = new Set(computeUnlockedCollectibles(previous).map((item) => item.itemId));
  return computeUnlockedCollectibles(next).filter((item) => !prevIds.has(item.itemId));
}

/**
 * Validates and applies username, avatar, and margin frame customization.
 * Players can only equip avatars or frames they have legitimately unlocked.
 */
export function sanitizeCustomizationPatch(
  current: PlayerProfile,
  patch: PlayerCustomizationPatch
): { ok: true; nextProfile: PlayerProfile } | { ok: false; error: string } {
  const unlockedAvatars = new Set(getUnlockedAvatarIds(current));
  const unlockedMargins = new Set(getUnlockedMarginIds(current));

  let nextUsername = current.username;
  if (patch.username !== undefined) {
    if (typeof patch.username !== 'string') {
      return { ok: false, error: 'Username must be text.' };
    }
    const trimmed = patch.username.trim().slice(0, 32);
    if (!trimmed) {
      return { ok: false, error: 'Username cannot be empty.' };
    }
    nextUsername = trimmed;
  }

  let nextAvatar = current.selectedAvatarId;
  if (patch.selectedAvatarId !== undefined) {
    if (typeof patch.selectedAvatarId !== 'string') {
      return { ok: false, error: 'Invalid avatar selection.' };
    }
    const cleaned = patch.selectedAvatarId.trim();
    if (cleaned !== '' && !unlockedAvatars.has(cleaned)) {
      return { ok: false, error: 'Complete that Counter-Persona card (200 pts) before equipping it.' };
    }
    nextAvatar = cleaned;
  }

  let nextMargin = current.selectedMarginId;
  if (patch.selectedMarginId !== undefined) {
    if (typeof patch.selectedMarginId !== 'string') {
      return { ok: false, error: 'Invalid margin border selection.' };
    }
    const cleaned = patch.selectedMarginId.trim();
    if (cleaned !== '' && !unlockedMargins.has(cleaned)) {
      return { ok: false, error: 'Unlock that margin border before equipping it.' };
    }
    nextMargin = cleaned;
  }

  return {
    ok: true,
    nextProfile: {
      ...current,
      username: nextUsername,
      selectedAvatarId: nextAvatar,
      selectedMarginId: nextMargin,
    },
  };
}
