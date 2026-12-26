import {
  ARCHETYPES,
  CASUAL_MARGINS,
  DEFAULT_ARCHETYPE_POINTS,
  REFILL_LEAD_COMMENTS,
  REFILL_TRIGGER_CLASSIFIED,
  TIERS,
  WRONG_CATEGORY_WEIGHTS,
} from './constants.ts';
import type {
  ArchetypeDefinition,
  ArchetypeId,
  FeedbackEntry,
  GameMode,
  MarginDefinition,
  PlayerProfile,
  ResponseCategory,
  TierName,
} from './types.ts';

export function roundPoints(value: number): number {
  return Math.round(value * 10) / 10;
}

export function scoreClassification(
  chosenCategory: ResponseCategory,
  correctCategory: ResponseCategory
): { isCorrect: boolean; pointsAwarded: number } {
  if (chosenCategory === correctCategory) {
    return { isCorrect: true, pointsAwarded: 1 };
  }
  return {
    isCorrect: false,
    pointsAwarded: WRONG_CATEGORY_WEIGHTS[chosenCategory],
  };
}

export function getTierForPoints(points: number): {
  tier: TierName | null;
  piecesUnlocked: number;
  nextTier: TierName | null;
  nextThreshold: number | null;
  isComplete: boolean;
} {
  let tier: TierName | null = null;
  let piecesUnlocked = 0;

  for (let i = 0; i < TIERS.length; i++) {
    if (points >= TIERS[i].requiredPoints) {
      tier = TIERS[i].name;
      piecesUnlocked = i + 1;
    }
  }

  const next = TIERS[piecesUnlocked] ?? null;
  return {
    tier,
    piecesUnlocked,
    nextTier: next ? next.name : null,
    nextThreshold: next ? next.requiredPoints : null,
    isComplete: piecesUnlocked >= TIERS.length,
  };
}

export function getUnlockedMargins(casualPoints: number): MarginDefinition[] {
  return CASUAL_MARGINS.filter((m) => casualPoints >= m.requiredPoints);
}

export function getTodayDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDailyArchetype(date: Date = new Date()): ArchetypeDefinition {
  const utcDays = Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
  );
  const index = ((utcDays % ARCHETYPES.length) + ARCHETYPES.length) % ARCHETYPES.length;
  return ARCHETYPES[index];
}

export function canEarnDailyProgress(profile: PlayerProfile, todayKey: string): boolean {
  return profile.lastDailyPlayedDate !== todayKey;
}

export function applyRoundResult(
  profile: PlayerProfile,
  params: {
    mode: GameMode;
    archetypeId: ArchetypeId | null;
    roundPointsAwarded: number;
    todayKey: string;
  }
): { updatedProfile: PlayerProfile; countedForDaily: boolean } {
  const earned = Math.max(0, roundPoints(params.roundPointsAwarded));

  if (params.mode === 'casual') {
    const updatedCasual = roundPoints(profile.casualPoints + earned);
    return {
      countedForDaily: false,
      updatedProfile: {
        ...profile,
        casualPoints: updatedCasual,
      },
    };
  }

  const canEarn = canEarnDailyProgress(profile, params.todayKey);
  if (!canEarn || !params.archetypeId) {
    return {
      countedForDaily: false,
      updatedProfile: profile,
    };
  }

  const currentArchetypePts = profile.archetypePoints[params.archetypeId] ?? 0;
  return {
    countedForDaily: true,
    updatedProfile: {
      ...profile,
      dailyPoints: roundPoints(profile.dailyPoints + earned),
      archetypePoints: {
        ...DEFAULT_ARCHETYPE_POINTS,
        ...profile.archetypePoints,
        [params.archetypeId]: roundPoints(currentArchetypePts + earned),
      },
      lastDailyPlayedDate: params.todayKey,
    },
  };
}

export function shouldTriggerRefill(
  classifiedCount: number,
  loadedCount: number,
  isRefilling: boolean
): boolean {
  if (isRefilling) return false;
  if (loadedCount <= 0) return false;
  const remainingBuffer = loadedCount - classifiedCount;
  if (remainingBuffer <= REFILL_LEAD_COMMENTS) {
    return classifiedCount >= REFILL_TRIGGER_CLASSIFIED || loadedCount < REFILL_TRIGGER_CLASSIFIED + REFILL_LEAD_COMMENTS;
  }
  return false;
}

export function sortFeedbackNewestFirst(items: FeedbackEntry[]): FeedbackEntry[] {
  return [...items].sort((a, b) => b.createdAt - a.createdAt);
}

export function sanitizeUsername(raw: string): string {
  return raw.trim().slice(0, 32);
}

export function mergeProfiles(local: PlayerProfile, remote: PlayerProfile): PlayerProfile {
  const mergedArchetypes: Record<ArchetypeId, number> = { ...DEFAULT_ARCHETYPE_POINTS };
  for (const key of Object.keys(DEFAULT_ARCHETYPE_POINTS) as ArchetypeId[]) {
    mergedArchetypes[key] = Math.max(
      local.archetypePoints[key] ?? 0,
      remote.archetypePoints[key] ?? 0
    );
  }
  const latestDailyDate =
    local.lastDailyPlayedDate >= remote.lastDailyPlayedDate
      ? local.lastDailyPlayedDate
      : remote.lastDailyPlayedDate;

  return {
    username:
      local.username && local.username !== 'Unbothered Player'
        ? local.username
        : remote.username || local.username,
    casualPoints: Math.max(local.casualPoints, remote.casualPoints),
    dailyPoints: Math.max(local.dailyPoints, remote.dailyPoints),
    archetypePoints: mergedArchetypes,
    lastDailyPlayedDate: latestDailyDate,
    selectedAvatarId: local.selectedAvatarId || remote.selectedAvatarId,
    selectedMarginId: local.selectedMarginId || remote.selectedMarginId,
  };
}

export const WHEEL_CATEGORY_ORDER: ResponseCategory[] = [
  'Deflect',
  'Counter',
  'Humor',
  'Disengage',
];

/**
 * Given a wheel rotation in degrees (clockwise positive), returns the category
 * currently aligned under the fixed top (0°) pointer arrow.
 * Base positions at 0° rotation: Top=Deflect (0°), Right=Counter (90°), Bottom=Humor (180°), Left=Disengage (270°).
 */
export function getCategoryAtTopArrow(rotationDeg: number): ResponseCategory {
  const normalized = ((-rotationDeg % 360) + 360) % 360;
  const index = Math.round(normalized / 90) % 4;
  return WHEEL_CATEGORY_ORDER[index];
}

/**
 * Snaps an arbitrary rotation angle to the nearest 90° quadrant alignment.
 */
export function snapWheelRotation(rotationDeg: number): number {
  return Math.round(rotationDeg / 90) * 90;
}

/**
 * Computes the shortest-path target rotation angle (in degrees) from currentRotationDeg
 * to bring targetCategory directly beneath the top (0°) pointer arrow.
 */
export function getShortestRotationForCategory(
  currentRotationDeg: number,
  targetCategory: ResponseCategory
): number {
  const targetIdx = WHEEL_CATEGORY_ORDER.indexOf(targetCategory);
  const desiredMod = (((-targetIdx * 90) % 360) + 360) % 360;
  const currentMod = ((currentRotationDeg % 360) + 360) % 360;
  let delta = desiredMod - currentMod;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  return currentRotationDeg + delta;
}

export function getScoreAssignmentInfo(params: {
  mode: GameMode;
  archetypeId: ArchetypeId | null;
  countedForDaily: boolean;
  totalPoints: number;
}): {
  archetypeName: string | null;
  counterName: string | null;
  assignmentLabel: string;
} {
  if (params.mode === 'casual') {
    return {
      archetypeName: null,
      counterName: null,
      assignmentLabel: `${params.totalPoints} points placed in the General Play section of your Player Profile.`,
    };
  }

  const arch = params.archetypeId
    ? ARCHETYPES.find((a) => a.id === params.archetypeId) ?? null
    : null;

  if (!arch) {
    return {
      archetypeName: null,
      counterName: null,
      assignmentLabel: 'Points recorded in your Daily Challenge profile section.',
    };
  }

  if (params.countedForDaily) {
    return {
      archetypeName: arch.name,
      counterName: arch.counterPersona.name,
      assignmentLabel: `${params.totalPoints} points assigned to ${arch.counterPersona.name} (${arch.name} counter) in your Player Profile.`,
    };
  }

  return {
    archetypeName: arch.name,
    counterName: arch.counterPersona.name,
    assignmentLabel: `Today's Daily Challenge was already recorded on the ${arch.counterPersona.name} (${arch.name} counter) in your Player Profile.`,
  };
}

export function getProfileUnlockSummary(profile: PlayerProfile): {
  unlockedAvatarCount: number;
  unlockedMarginCount: number;
} {
  const unlockedAvatarCount = ARCHETYPES.filter(
    (arch) => getTierForPoints(profile.archetypePoints[arch.id] ?? 0).isComplete
  ).length;
  const unlockedMarginCount = getUnlockedMargins(profile.casualPoints).length;
  return { unlockedAvatarCount, unlockedMarginCount };
}
