import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { createDefaultProfile } from './constants.ts';
import {
  computeUnlockedCollectibles,
  diffNewlyUnlockedCollectibles,
  isSafeFirestoreId,
  normalizePlayerProfile,
  sanitizeCustomizationPatch,
} from './playerSync.ts';
import {
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  fromFirestoreFields,
  parseCookieHeader,
  sealRefreshToken,
  toFirestoreFields,
  unsealRefreshToken,
} from '../server/firebaseRest.ts';

test('isSafeFirestoreId validates document IDs strictly', () => {
  assert.equal(isSafeFirestoreId('uid_abc-123'), true);
  assert.equal(isSafeFirestoreId(''), false);
  assert.equal(isSafeFirestoreId('bad/path'), false);
  assert.equal(isSafeFirestoreId('a'.repeat(129)), false);
  assert.equal(isSafeFirestoreId('has space'), false);
});

test('computeUnlockedCollectibles and diffNewlyUnlockedCollectibles track avatars and margins', () => {
  const base = createDefaultProfile();
  assert.equal(computeUnlockedCollectibles(base).length, 0);

  const afterCasual = normalizePlayerProfile({
    ...base,
    casualPoints: 105,
  });
  const casualUnlocks = diffNewlyUnlockedCollectibles(base, afterCasual);
  assert.deepEqual(
    casualUnlocks.map((u) => u.itemId),
    ['margin_prism', 'margin_vapor']
  );

  const afterDaily = normalizePlayerProfile({
    ...afterCasual,
    dailyPoints: 200,
    archetypePoints: {
      ...afterCasual.archetypePoints,
      personal_attacker: 200,
    },
  });
  const dailyUnlocks = diffNewlyUnlockedCollectibles(afterCasual, afterDaily);
  assert.equal(dailyUnlocks.length, 1);
  assert.equal(dailyUnlocks[0].itemId, 'avatar_boundarykeeper');
  assert.equal(dailyUnlocks[0].name, 'THE BOUNDARYSETTER');
});

test('sanitizeCustomizationPatch blocks equipping locked avatars or frames', () => {
  const base = createDefaultProfile();
  const lockedAvatar = sanitizeCustomizationPatch(base, { selectedAvatarId: 'unapologetic' });
  assert.equal(lockedAvatar.ok, false);

  const lockedMargin = sanitizeCustomizationPatch(base, { selectedMarginId: 'margin_sovereign' });
  assert.equal(lockedMargin.ok, false);

  const emptyName = sanitizeCustomizationPatch(base, { username: '   ' });
  assert.equal(emptyName.ok, false);

  const progressed = normalizePlayerProfile({
    ...base,
    casualPoints: 210,
    archetypePoints: { ...base.archetypePoints, dismissive: 200 },
  });
  const valid = sanitizeCustomizationPatch(progressed, {
    username: '  CalmPlayer  ',
    selectedAvatarId: 'unapologetic',
    selectedMarginId: 'margin_sovereign',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.nextProfile.username, 'CalmPlayer');
    assert.equal(valid.nextProfile.selectedAvatarId, 'unapologetic');
    assert.equal(valid.nextProfile.selectedMarginId, 'margin_sovereign');
  }
});

test('Firestore REST value encoding/decoding round-trips nested profiles cleanly', () => {
  const sample = {
    uid: 'anon_123',
    username: 'Tester',
    casualPoints: 42.5,
    dailyPoints: 10,
    isPublic: true,
    unlockedAvatarIds: ['unapologetic'],
    archetypePoints: { dismissive: 10, mocking: 0 },
    nothing: null,
  };
  const encoded = toFirestoreFields(sample);
  const decoded = fromFirestoreFields(encoded);
  assert.deepEqual(decoded, sample);
});

test('sealRefreshToken / unsealRefreshToken encrypts cookies with AES-256-GCM', () => {
  const key = crypto.randomBytes(32);
  const secret = 'AMf-vBx-sample-firebase-refresh-token-value';
  const sealed = sealRefreshToken(secret, key);
  assert.equal(sealed.includes(secret), false);
  assert.equal(unsealRefreshToken(sealed, key), secret);
  assert.equal(unsealRefreshToken(`${sealed}x`, key), null);
  assert.equal(unsealRefreshToken(sealed, crypto.randomBytes(32)), null);

  const header = buildSessionCookieHeader(sealed, { secure: true });
  assert.ok(header.includes('HttpOnly'));
  assert.ok(header.includes('Secure'));
  assert.ok(header.includes('SameSite=None'));
  assert.ok(header.includes('Partitioned'));

  const parsed = parseCookieHeader(header.split(';')[0]);
  assert.equal(unsealRefreshToken(parsed.muted_fb_rt, key), secret);

  const cleared = buildClearSessionCookieHeader({ secure: true });
  assert.ok(cleared.includes('Max-Age=0'));
});
