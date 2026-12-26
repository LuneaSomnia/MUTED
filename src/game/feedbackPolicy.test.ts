import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AD_DISMISSED_COOLDOWN_MS,
  DAILY_FEEDBACK_LIMIT,
  canSubmitFeedbackToday,
  computeCooldownRemainingMs,
  getNextUtcResetLabel,
  getRemainingFeedbackQuota,
  getUtcDateKey,
  isValidAdSenseClientId,
  isValidUtcDateKey,
  resolveAdOutcomeToStep,
  validateFeedbackDraft,
} from './feedbackPolicy';

test('DAILY_FEEDBACK_LIMIT is capped at 5 per day per account', () => {
  assert.equal(DAILY_FEEDBACK_LIMIT, 5);
  assert.equal(getRemainingFeedbackQuota(0), 5);
  assert.equal(getRemainingFeedbackQuota(3), 2);
  assert.equal(getRemainingFeedbackQuota(5), 0);
  assert.equal(getRemainingFeedbackQuota(9), 0);
  assert.equal(canSubmitFeedbackToday(4), true);
  assert.equal(canSubmitFeedbackToday(5), false);
  assert.equal(canSubmitFeedbackToday(6), false);
});

test('getUtcDateKey formats UTC YYYY-MM-DD and validates format', () => {
  const sample = Date.UTC(2026, 11, 5, 23, 59, 59);
  const key = getUtcDateKey(sample);
  assert.equal(key, '2026-12-05');
  assert.equal(isValidUtcDateKey(key), true);
  assert.equal(isValidUtcDateKey('2026-12-5'), false);
  assert.equal(isValidUtcDateKey('not-a-date'), false);
});

test('isValidAdSenseClientId accepts valid ca-pub IDs and rejects invalid values', () => {
  assert.equal(isValidAdSenseClientId('ca-pub-1234567890123456'), true);
  assert.equal(isValidAdSenseClientId('  ca-pub-9876543210  '), true);
  assert.equal(isValidAdSenseClientId(''), false);
  assert.equal(isValidAdSenseClientId('pub-1234567890123456'), false);
  assert.equal(isValidAdSenseClientId('ca-pub-abc'), false);
  assert.equal(isValidAdSenseClientId('ca-pub-12345'), false);
});

test('validateFeedbackDraft trims valid feedback and rejects empty or oversized text', () => {
  assert.deepEqual(validateFeedbackDraft('   '), {
    valid: false,
    trimmed: '',
    error: 'Please write your feedback before submitting.',
  });
  assert.deepEqual(validateFeedbackDraft('  Great game!  '), {
    valid: true,
    trimmed: 'Great game!',
    error: null,
  });
  const tooLong = validateFeedbackDraft('a'.repeat(501));
  assert.equal(tooLong.valid, false);
  assert.ok(tooLong.error?.includes('500'));
});

test('getNextUtcResetLabel reports remaining UTC hours and minutes cleanly', () => {
  const threeHoursTwenty = Date.UTC(2026, 11, 23, 20, 40, 0);
  assert.equal(getNextUtcResetLabel(threeHoursTwenty), 'Resets in 3h 20m');

  const fifteenMins = Date.UTC(2026, 11, 23, 23, 45, 0);
  assert.equal(getNextUtcResetLabel(fifteenMins), 'Resets in 15m');
});

test('computeCooldownRemainingMs and resolveAdOutcomeToStep enforce safe transitions', () => {
  const now = 100_000;
  assert.equal(computeCooldownRemainingMs(now - 3000, AD_DISMISSED_COOLDOWN_MS, now), 5000);
  assert.equal(computeCooldownRemainingMs(now - 9000, AD_DISMISSED_COOLDOWN_MS, now), 0);
  assert.equal(computeCooldownRemainingMs(null, AD_DISMISSED_COOLDOWN_MS, now), 0);

  assert.equal(resolveAdOutcomeToStep('viewed'), 'submitting');
  assert.equal(resolveAdOutcomeToStep('dismissed'), 'dismissed');
  assert.equal(resolveAdOutcomeToStep('unavailable'), 'dismissed');
  assert.equal(resolveAdOutcomeToStep('error'), 'dismissed');
});
