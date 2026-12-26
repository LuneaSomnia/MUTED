import type { ArchetypeId, GameMode, PlayerProfile } from '../game/types';
import type { CollectibleUnlockRecord, PlayerCustomizationPatch } from '../game/playerSync';

const API_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'MutedClient',
};

export interface PlayerSessionResponse {
  configured: boolean;
  mode: 'firebase' | 'local';
  uid: string | null;
  isAnonymous: boolean;
  isNewPlayer: boolean;
  profile: PlayerProfile | null;
  unlocks: string[];
  error?: string;
}

export interface MatchCompleteResponse {
  ok: boolean;
  matchId: string;
  countedForDaily: boolean;
  profile: PlayerProfile;
  newlyUnlocked: CollectibleUnlockRecord[];
}

export interface ProfileCustomizationResponse {
  ok: boolean;
  profile: PlayerProfile;
}

/**
 * First visit: creates a device-bound Firebase Anonymous identity + initial profile doc on the server.
 * Returning visit: restores the existing player's profile progression and unlocked collectibles.
 * Credentials stay strictly on the server and are never sent to the browser.
 */
export async function ensurePlayerSession(): Promise<PlayerSessionResponse> {
  const res = await fetch('/api/player/session', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { 'X-Requested-With': 'MutedClient' },
  });
  const data = (await res.json()) as PlayerSessionResponse;
  if (!res.ok) {
    return {
      configured: Boolean(data?.configured),
      mode: 'local',
      uid: null,
      isAnonymous: false,
      isNewPlayer: false,
      profile: null,
      unlocks: [],
      error: data?.error || 'Could not reach cloud save right now.',
    };
  }
  return data;
}

/**
 * Persists match completion, updates cumulative points, writes a match history doc,
 * and atomically saves any newly unlocked collectibles in Firestore via the server proxy.
 */
export async function recordMatchCompletion(params: {
  mode: GameMode;
  archetypeId: ArchetypeId | null;
  totalPoints: number;
  classifiedCount: number;
  correctCount: number;
  todayKey: string;
}): Promise<MatchCompleteResponse | null> {
  try {
    const res = await fetch('/api/player/match-complete', {
      method: 'POST',
      credentials: 'same-origin',
      headers: API_HEADERS,
      body: JSON.stringify(params),
    });
    if (!res.ok) return null;
    return (await res.json()) as MatchCompleteResponse;
  } catch {
    return null;
  }
}

/**
 * Explicitly persists an unlocked collectible item under the player's account.
 */
export async function persistCollectibleUnlock(itemId: string): Promise<boolean> {
  try {
    const res = await fetch('/api/player/unlocks', {
      method: 'POST',
      credentials: 'same-origin',
      headers: API_HEADERS,
      body: JSON.stringify({ itemId }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Persists player profile customization (display name, selected Counter-Persona card, and frame).
 */
export async function saveProfileCustomization(
  patch: PlayerCustomizationPatch
): Promise<ProfileCustomizationResponse | null> {
  try {
    const res = await fetch('/api/player/profile', {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: API_HEADERS,
      body: JSON.stringify(patch),
    });
    if (!res.ok) return null;
    return (await res.json()) as ProfileCustomizationResponse;
  } catch {
    return null;
  }
}
