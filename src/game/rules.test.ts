import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARCHETYPES,
  CASUAL_COUNTDOWN_ARTWORK_SRC,
  CASUAL_COUNTDOWN_BORDER_INSET,
  CASUAL_COUNTDOWN_BORDER_SRC,
  CASUAL_MARGINS,
  CATEGORIES,
  createDefaultProfile,
  DAILY_COUNTDOWN_ARTWORKS,
  DAILY_COUNTDOWN_BORDER_INSET,
  DAILY_COUNTDOWN_BORDER_SRC,
  DAILY_INTRO_COUNTDOWN_SECONDS,
  FEATURED_SCOREBOARD_ARTWORK_SRC,
  FEATURED_SCOREBOARD_BORDER_INSET,
  FEATURED_SCOREBOARD_BORDER_SRC,
  INITIAL_BATCH_SIZE,
  MAX_COMMENT_CHARS,
  MAX_COMMENT_WORDS,
  MIN_COMMENT_WORDS,
  REFILL_BATCH_SIZE,
  REFILL_TRIGGER_CLASSIFIED,
  SCOREBOARD_HOLD_SECONDS,
  SCOREBOARD_SERENITY_MESSAGE,
} from './constants';
import {
  archetypeIdToKey,
  archetypeKeyToId,
  checkEvidenceGrounding,
  countCommentWords,
  filterAndNormalizeCommentBatch,
  toGeneratedComment,
  validateStructuredComment,
} from './commentPolicy';
import {
  appendUniqueToBatch,
  getPoolKey,
  mergeIntoPool,
  needsPoolReplenishment,
  selectBatchFromPool,
} from './commentPool';
import {
  applyRoundResult,
  canEarnDailyProgress,
  getCategoryAtTopArrow,
  getDailyArchetype,
  getProfileUnlockSummary,
  getScoreAssignmentInfo,
  getShortestRotationForCategory,
  getTierForPoints,
  getTodayDateKey,
  getUnlockedMargins,
  roundPoints,
  scoreClassification,
  shouldTriggerRefill,
  snapWheelRotation,
  sortFeedbackNewestFirst,
} from './rules';

test('scoreClassification awards 1 point on exact match and category weight on mismatch', () => {
  assert.deepEqual(scoreClassification('Deflect', 'Deflect'), {
    isCorrect: true,
    pointsAwarded: 1,
  });
  assert.deepEqual(scoreClassification('Disengage', 'Counter'), {
    isCorrect: false,
    pointsAwarded: 0.2,
  });
  assert.deepEqual(scoreClassification('Humor', 'Counter'), {
    isCorrect: false,
    pointsAwarded: 0.1,
  });
  assert.deepEqual(scoreClassification('Counter', 'Deflect'), {
    isCorrect: false,
    pointsAwarded: 0.1,
  });
  assert.deepEqual(scoreClassification('Deflect', 'Disengage'), {
    isCorrect: false,
    pointsAwarded: 0.1,
  });
});

test('roundPoints eliminates floating-point precision drift', () => {
  assert.equal(roundPoints(0.1 + 0.2), 0.3);
  assert.equal(roundPoints(1.0 + 0.1 + 0.2), 1.3);
});

test('getTierForPoints unlocks jigsaw pieces at 50, 100, 150, and 200', () => {
  assert.deepEqual(getTierForPoints(0), {
    tier: null,
    piecesUnlocked: 0,
    nextTier: 'Novice',
    nextThreshold: 50,
    isComplete: false,
  });
  assert.deepEqual(getTierForPoints(50), {
    tier: 'Novice',
    piecesUnlocked: 1,
    nextTier: 'Competent',
    nextThreshold: 100,
    isComplete: false,
  });
  assert.deepEqual(getTierForPoints(150), {
    tier: 'Proficient',
    piecesUnlocked: 3,
    nextTier: 'Expert',
    nextThreshold: 200,
    isComplete: false,
  });
  assert.deepEqual(getTierForPoints(200), {
    tier: 'Expert',
    piecesUnlocked: 4,
    nextTier: null,
    nextThreshold: null,
    isComplete: true,
  });
});

test('getUnlockedMargins returns progressive casual border unlocks', () => {
  assert.equal(getUnlockedMargins(49).length, 0);
  assert.equal(getUnlockedMargins(50).length, 1);
  assert.equal(getUnlockedMargins(120).length, 2);
  assert.equal(getUnlockedMargins(200).length, 4);
});

test('daily challenge only counts the first playthrough per calendar day', () => {
  const base = createDefaultProfile();
  const today = '2026-12-14';
  assert.equal(canEarnDailyProgress(base, today), true);

  const first = applyRoundResult(base, {
    mode: 'daily',
    archetypeId: 'provocateur',
    roundPointsAwarded: 24.3,
    todayKey: today,
  });
  assert.equal(first.countedForDaily, true);
  assert.equal(first.updatedProfile.dailyPoints, 24.3);
  assert.equal(first.updatedProfile.archetypePoints.provocateur, 24.3);
  assert.equal(first.updatedProfile.lastDailyPlayedDate, today);

  assert.equal(canEarnDailyProgress(first.updatedProfile, today), false);

  const second = applyRoundResult(first.updatedProfile, {
    mode: 'daily',
    archetypeId: 'provocateur',
    roundPointsAwarded: 30,
    todayKey: today,
  });
  assert.equal(second.countedForDaily, false);
  assert.equal(second.updatedProfile.dailyPoints, 24.3);
  assert.equal(second.updatedProfile.archetypePoints.provocateur, 24.3);

  const nextDay = applyRoundResult(second.updatedProfile, {
    mode: 'daily',
    archetypeId: 'know_it_all',
    roundPointsAwarded: 18,
    todayKey: '2026-12-15',
  });
  assert.equal(nextDay.countedForDaily, true);
  assert.equal(nextDay.updatedProfile.dailyPoints, 42.3);
  assert.equal(nextDay.updatedProfile.archetypePoints.know_it_all, 18);
});

test('getDailyArchetype cycles deterministically across consecutive days', () => {
  const seen = new Set<string>();
  for (let d = 1; d <= 6; d++) {
    const arch = getDailyArchetype(new Date(2026, 11, d));
    seen.add(arch.id);
  }
  assert.equal(seen.size, 6);
  assert.equal(getTodayDateKey(new Date(2026, 11, 14)), '2026-12-14');
});

test('shouldTriggerRefill uses 40 initial / 35 trigger / +40 refill across multiple batches', () => {
  assert.equal(INITIAL_BATCH_SIZE, 40);
  assert.equal(REFILL_TRIGGER_CLASSIFIED, 35);
  assert.equal(REFILL_BATCH_SIZE, 40);

  // Initial batch of 40 loaded: does not fire at 34, fires at 35
  assert.equal(shouldTriggerRefill(34, 40, false), false);
  assert.equal(shouldTriggerRefill(35, 40, false), true);
  assert.equal(shouldTriggerRefill(35, 40, true), false);

  // After +40 refill arrives (80 loaded): stays idle from 36..74, fires again at 75
  assert.equal(shouldTriggerRefill(36, 80, false), false);
  assert.equal(shouldTriggerRefill(45, 80, false), false);
  assert.equal(shouldTriggerRefill(74, 80, false), false);
  assert.equal(shouldTriggerRefill(75, 80, false), true);
});

test('sortFeedbackNewestFirst arranges newer feedback at the top', () => {
  const sorted = sortFeedbackNewestFirst([
    { id: '1', authorName: 'A', message: 'Old', createdAt: 100 },
    { id: '2', authorName: 'B', message: 'New', createdAt: 300 },
    { id: '3', authorName: 'C', message: 'Mid', createdAt: 200 },
  ]);
  assert.deepEqual(
    sorted.map((x) => x.id),
    ['2', '3', '1']
  );
});

test('General Play wheel maps clockwise and anticlockwise rotations to top-arrow categories', () => {
  assert.equal(getCategoryAtTopArrow(0), 'Deflect');
  assert.equal(getCategoryAtTopArrow(90), 'Disengage');
  assert.equal(getCategoryAtTopArrow(-90), 'Counter');
  assert.equal(getCategoryAtTopArrow(180), 'Humor');
  assert.equal(getCategoryAtTopArrow(360), 'Deflect');
  assert.equal(getCategoryAtTopArrow(44), 'Deflect');
  assert.equal(getCategoryAtTopArrow(46), 'Disengage');

  assert.equal(snapWheelRotation(82), 90);
  assert.equal(snapWheelRotation(-84), -90);

  assert.equal(getShortestRotationForCategory(0, 'Counter'), -90);
  assert.equal(getShortestRotationForCategory(0, 'Disengage'), 90);
  assert.equal(getShortestRotationForCategory(90, 'Humor'), 180);
});

test('Daily Challenge countdown uses 5s and exposes all 6 archetype and 4 category descriptions', () => {
  assert.equal(DAILY_INTRO_COUNTDOWN_SECONDS, 5);
  assert.equal(CATEGORIES.length, 4);
  assert.equal(ARCHETYPES.length, 6);
  const byName = new Map(ARCHETYPES.map((a) => [a.name, a.description]));
  assert.equal(
    byName.get('The Dismissive One'),
    'Makes others feel foolish for their interests, opinions or preferences.'
  );
  assert.equal(
    byName.get('The Provocateur'),
    'Deliberately baits people into emotional reactions.'
  );
  assert.equal(
    byName.get('The Know-It-All'),
    'Uses false authority, selective facts or intellectual superiority.'
  );
  assert.equal(
    byName.get('The Goalpost Mover'),
    'Changes arguments whenever their original position is challenged.'
  );
  assert.equal(
    byName.get('The Personal Attacker'),
    'Abandons the argument and targets the individual.'
  );
  assert.equal(
    byName.get('The Mocking One'),
    'Uses ridicule and sarcasm to belittle people or things they appreciate.'
  );
});

test('Scoreboard exposes uniform serenity message, 5s hold, and assignment descriptions', () => {
  assert.equal(SCOREBOARD_HOLD_SECONDS, 5);
  assert.ok(SCOREBOARD_SERENITY_MESSAGE.toLowerCase().includes('social media'));
  assert.ok(SCOREBOARD_SERENITY_MESSAGE.toLowerCase().includes('shallow'));

  const casual = getScoreAssignmentInfo({
    mode: 'casual',
    archetypeId: null,
    countedForDaily: false,
    totalPoints: 14.2,
  });
  assert.equal(casual.archetypeName, null);
  assert.ok(casual.assignmentLabel.includes('General Play'));
  assert.ok(casual.assignmentLabel.includes('14.2'));

  const dailyCounted = getScoreAssignmentInfo({
    mode: 'daily',
    archetypeId: 'dismissive',
    countedForDaily: true,
    totalPoints: 19,
  });
  assert.equal(dailyCounted.archetypeName, 'The Dismissive One');
  assert.equal(dailyCounted.counterName, 'THE UNAPOLOGETIC');
  assert.ok(dailyCounted.assignmentLabel.includes('THE UNAPOLOGETIC'));
  assert.ok(dailyCounted.assignmentLabel.includes('19'));

  const dailyRepeat = getScoreAssignmentInfo({
    mode: 'daily',
    archetypeId: 'provocateur',
    countedForDaily: false,
    totalPoints: 11,
  });
  assert.equal(dailyRepeat.archetypeName, 'The Provocateur');
  assert.ok(dailyRepeat.assignmentLabel.includes('already recorded'));
});

test('getProfileUnlockSummary counts unlocked avatar cards and margin borders', () => {
  const empty = createDefaultProfile();
  assert.deepEqual(getProfileUnlockSummary(empty), {
    unlockedAvatarCount: 0,
    unlockedMarginCount: 0,
  });

  const rich = {
    ...empty,
    casualPoints: 160,
    archetypePoints: {
      ...empty.archetypePoints,
      dismissive: 200,
      provocateur: 199,
      know_it_all: 215,
    },
  };
  assert.deepEqual(getProfileUnlockSummary(rich), {
    unlockedAvatarCount: 2,
    unlockedMarginCount: 3,
  });
});

test('validateStructuredComment admits realistic hostile comment with independent archetype & ideal_response', () => {
  const sample = {
    comment: 'Only a completely clueless idiot would enjoy that boring movie.',
    eligible: true,
    negativity_type: ['dismissal', 'personal_attack'],
    target: "someone's taste and intelligence",
    primary_tactic: 'insulting anyone who likes the movie',
    archetype: 'dismissive_one',
    context: "mocking and insulting someone's preference for a movie",
    evidence: 'clueless idiot',
    ideal_response: 'disengage',
    explanation:
      'The comment directly insults the intelligence of anyone who likes the movie rather than offering a genuine topic to discuss, making disengagement the healthiest response.',
  };

  const result = validateStructuredComment(sample);
  assert.equal(result.valid, true);
  if (result.valid) {
    assert.equal(result.normalized.archetype, 'dismissive_one');
    assert.equal(result.normalized.ideal_response, 'disengage');
    const gameItem = toGeneratedComment(result.normalized, 'c_test_1');
    assert.equal(gameItem.category, 'Disengage');
  }
});

test('validateStructuredComment preserves 3-dimensional independence across same archetype', () => {
  const tasteSnob = {
    comment: 'Only desperate casuals still bother defending that painfully slow album.',
    eligible: true,
    negativity_type: ['dismissal', 'condescension'],
    target: "someone's music preference",
    primary_tactic: 'shaming taste in music without personal insults',
    archetype: 'dismissive_one',
    context: 'belittling a casual music preference to pressure them into defending it',
    evidence: 'painfully slow album',
    ideal_response: 'deflect',
    explanation:
      'Taste preferences do not require justification; calmly redirecting avoids taking the bait.',
  };

  const res = validateStructuredComment(tasteSnob);
  assert.equal(res.valid, true);

  const misinformationCase = {
    comment: 'Wake up, drinking warm lemon water melts belly fat overnight.',
    eligible: true,
    negativity_type: ['misinformation', 'condescension'],
    target: 'health advice readers',
    primary_tactic: 'stating false health claim with condescending certainty',
    archetype: 'know_it_all',
    context: 'spreading misleading nutrition claims disguised as confident advice',
    evidence: 'lemon water melts belly fat',
    ideal_response: 'counter',
    explanation:
      'A brief factual correction prevents misleading health claims from going unchallenged.',
  };
  assert.equal(validateStructuredComment(misinformationCase).valid, true);

  const playfulHumor = {
    comment: 'He proudly poured bright yellow mustard onto a prime steak.',
    eligible: true,
    negativity_type: ['mockery'],
    target: 'cooking choice',
    primary_tactic: 'lighthearted playful teasing over food',
    archetype: 'mocking_one',
    context: 'playful comment thread roasting a food combo',
    evidence: 'mustard onto a prime steak',
    ideal_response: 'humor',
    explanation: 'Petty, lighthearted teasing is easily laughed off with humor.',
  };
  assert.equal(validateStructuredComment(playfulHumor).valid, true);
});

test('validateStructuredComment enforces 8-10 word range and rejects ambiguous hybrid categories', () => {
  assert.equal(MIN_COMMENT_WORDS, 8);
  assert.equal(MAX_COMMENT_WORDS, 10);
  assert.equal(MAX_COMMENT_CHARS, 92);
  assert.equal(countCommentWords('Only casuals still hype that mid album.'), 7);
  assert.equal(countCommentWords('One two three four five six seven eight.'), 8);
  assert.equal(countCommentWords('One two three four five six seven eight nine ten.'), 10);
  assert.equal(countCommentWords('One two three four five six seven eight nine ten eleven.'), 11);

  // 7-word comment MUST be rejected (below minimum 8 words)
  assert.equal(
    validateStructuredComment({
      comment: 'Only casuals still hype that mid album.',
      eligible: true,
      negativity_type: ['dismissal'],
      target: 'music taste',
      primary_tactic: 'taste dismissal',
      archetype: 'dismissive_one',
      context: 'music thread',
      evidence: 'hype that mid album',
      ideal_response: 'deflect',
      explanation: 'Too short — 7 words must be rejected.',
    }).valid,
    false
  );

  // 11-word comment MUST be rejected (above maximum 10 words)
  assert.equal(
    validateStructuredComment({
      comment: 'Only desperate casuals still hype up that really mid pop album.',
      eligible: true,
      negativity_type: ['dismissal'],
      target: 'music taste',
      primary_tactic: 'taste dismissal',
      archetype: 'dismissive_one',
      context: 'music thread',
      evidence: 'really mid pop album',
      ideal_response: 'deflect',
      explanation: 'Too long — 11 words must be rejected.',
    }).valid,
    false
  );

  // 8-word, 9-word, and 10-word comments MUST be accepted when unambiguous
  assert.equal(
    validateStructuredComment({
      comment: 'Nobody with actual taste still defends that show.',
      eligible: true,
      negativity_type: ['dismissal'],
      target: 'TV taste',
      primary_tactic: 'taste gatekeeping',
      archetype: 'dismissive_one',
      context: 'TV thread',
      evidence: 'actual taste',
      ideal_response: 'deflect',
      explanation: 'Eight words exact and clearly condescending taste gatekeeping.',
    }).valid,
    true
  );

  // Mere disagreement without trolling markers MUST be rejected
  assert.equal(
    validateStructuredComment({
      comment: 'I personally prefer the older album over this release.',
      eligible: true,
      negativity_type: ['dismissal'],
      target: 'music preference',
      primary_tactic: 'ordinary opinion',
      archetype: 'dismissive_one',
      context: 'music chat',
      evidence: 'prefer the older album',
      ideal_response: 'deflect',
      explanation: 'Mere disagreement is not online negativity or trolling.',
    }).valid,
    false
  );

  // Hybrid mockery + personal_attack MUST NOT be Humor (must be Disengage)
  assert.equal(
    validateStructuredComment({
      comment: 'Those clunky shoes look ridiculous on you.',
      eligible: true,
      negativity_type: ['mockery', 'personal_attack'],
      target: 'appearance',
      primary_tactic: 'mocking personal attack',
      archetype: 'mocking_one',
      context: 'fashion post',
      evidence: 'clunky shoes',
      ideal_response: 'humor',
      explanation: 'Hybrid should be rejected for Humor.',
    }).valid,
    false
  );

  // Misinformation + mockery MUST NOT be Counter (ambiguous)
  assert.equal(
    validateStructuredComment({
      comment: 'Haha lemon water melts fat overnight, wake up.',
      eligible: true,
      negativity_type: ['misinformation', 'mockery'],
      target: 'health readers',
      primary_tactic: 'mocking misinformation',
      archetype: 'know_it_all',
      context: 'nutrition thread',
      evidence: 'lemon water melts fat',
      ideal_response: 'counter',
      explanation: 'Mixed mockery + misinformation is ambiguous.',
    }).valid,
    false
  );

  // Cruel humiliation MUST NOT be Humor
  assert.equal(
    validateStructuredComment({
      comment: 'Wearing those sneakers outside is deeply embarrassing.',
      eligible: true,
      negativity_type: ['mockery'],
      target: 'outfit',
      primary_tactic: 'humiliation',
      archetype: 'mocking_one',
      context: 'sneaker post',
      evidence: 'deeply embarrassing',
      ideal_response: 'humor',
      explanation: 'Humiliating comments are not lighthearted humor.',
    }).valid,
    false
  );

  // Dry dismissal + mockery MUST NOT be Deflect (ambiguous with Humor)
  assert.equal(
    validateStructuredComment({
      comment: 'That playlist sounds like elevator music lol.',
      eligible: true,
      negativity_type: ['dismissal', 'mockery'],
      target: 'music taste',
      primary_tactic: 'taste mockery',
      archetype: 'dismissive_one',
      context: 'music post',
      evidence: 'elevator music',
      ideal_response: 'deflect',
      explanation: 'Mixed dismissal and mockery is ambiguous.',
    }).valid,
    false
  );

  // Misinformation as primary behavior MUST NOT be Disengage
  assert.equal(
    validateStructuredComment({
      comment: 'Everyone knows microwaves make food radioactive.',
      eligible: true,
      negativity_type: ['misinformation', 'condescension'],
      target: 'kitchen science',
      primary_tactic: 'false claim',
      archetype: 'know_it_all',
      context: 'cooking post',
      evidence: 'microwaves make food radioactive',
      ideal_response: 'disengage',
      explanation: 'Should be Counter, not Disengage.',
    }).valid,
    false
  );

  // Pure dry dismissal with no attack/bait MUST NOT be Disengage
  assert.equal(
    validateStructuredComment({
      comment: 'Pop music is not real music anyway.',
      eligible: true,
      negativity_type: ['dismissal'],
      target: 'music taste',
      primary_tactic: 'gatekeeping taste',
      archetype: 'dismissive_one',
      context: 'music forum',
      evidence: 'not real music',
      ideal_response: 'disengage',
      explanation: 'Pure taste snobbery belongs in Deflect.',
    }).valid,
    false
  );

  // Comedic visual simile MUST NOT be Deflect (belongs in Humor)
  assert.equal(
    validateStructuredComment({
      comment: 'Vintage sneakers look like hospital shoes.',
      eligible: true,
      negativity_type: ['dismissal'],
      target: 'sneakers',
      primary_tactic: 'funny comparison',
      archetype: 'dismissive_one',
      context: 'fashion post',
      evidence: 'look like hospital shoes',
      ideal_response: 'deflect',
      explanation: 'Goofy simile belongs in Humor, not Deflect.',
    }).valid,
    false
  );
});

test('validateStructuredComment rejects ineligible, polite, ungrounded, and rubric-violating items', () => {
  // 1. Ineligible neutral/constructive comment
  assert.equal(
    validateStructuredComment({
      comment: 'I personally felt the second half dragged a bit, though the soundtrack was great.',
      eligible: false,
      negativity_type: ['dismissal'],
      target: 'movie pacing',
      primary_tactic: 'critique',
      archetype: 'dismissive_one',
      context: 'ordinary disagreement',
      evidence: 'second half dragged',
      ideal_response: 'deflect',
      explanation: 'Constructive personal opinion.',
    }).valid,
    false
  );

  // 2. Polite coping reply disguised as eligible
  assert.equal(
    validateStructuredComment({
      comment: "Let's agree to disagree and respect everyone's opinion here.",
      eligible: true,
      negativity_type: ['dismissal'],
      target: 'reader',
      primary_tactic: 'polite disagreement',
      archetype: 'dismissive_one',
      context: 'calm reply',
      evidence: 'agree to disagree',
      ideal_response: 'deflect',
      explanation: 'Should have been rejected.',
    }).valid,
    false
  );

  // 3. Ungrounded / hallucinated evidence
  assert.equal(
    checkEvidenceGrounding('Nice try pretending you understand finance.', 'you are totally broke'),
    false
  );
  assert.equal(
    validateStructuredComment({
      comment: 'Nice try pretending you understand finance.',
      eligible: true,
      negativity_type: ['condescension'],
      target: 'reader expertise',
      primary_tactic: 'belittling knowledge',
      archetype: 'know_it_all',
      context: 'condescending reply',
      evidence: 'you are totally broke',
      ideal_response: 'disengage',
      explanation: 'Condescending dismissal.',
    }).valid,
    false
  );

  // 4. Direct personal insult must not be mapped to counter or humor
  assert.equal(
    validateStructuredComment({
      comment: 'Only an idiot would enjoy that movie.',
      eligible: true,
      negativity_type: ['dismissal', 'personal_attack'],
      target: 'taste and intelligence',
      primary_tactic: 'insulting movie fans',
      archetype: 'dismissive_one',
      context: 'insulting taste',
      evidence: 'Only an idiot',
      ideal_response: 'counter',
      explanation: 'Wrong category.',
    }).valid,
    false
  );

  // 5. Counter without misinformation must be rejected
  assert.equal(
    validateStructuredComment({
      comment: 'Imagine caring this much about an animated show.',
      eligible: true,
      negativity_type: ['dismissal', 'mockery'],
      target: 'hobby interest',
      primary_tactic: 'mocking enthusiasm',
      archetype: 'mocking_one',
      context: 'belittling a fan',
      evidence: 'caring this much',
      ideal_response: 'counter',
      explanation: 'Cannot counter without a factual claim.',
    }).valid,
    false
  );

  // 6. Plain neutral trivia or polite correction lacking negativity/hostility must be rejected
  assert.equal(
    validateStructuredComment({
      comment: 'The director literally stated in an interview that the main character died in the first scene.',
      eligible: true,
      negativity_type: ['misinformation'],
      target: 'movie plot claim',
      primary_tactic: 'false claim',
      archetype: 'know_it_all',
      context: 'movie discussion',
      evidence: 'literally stated',
      ideal_response: 'counter',
      explanation: 'Misinformation.',
    }).valid,
    false
  );

  assert.equal(
    validateStructuredComment({
      comment: 'Actually, the patch notes prove that weapon was nerfed by fifty percent last Tuesday.',
      eligible: true,
      negativity_type: ['misinformation'],
      target: 'game patch notes',
      primary_tactic: 'correction',
      archetype: 'know_it_all',
      context: 'game thread',
      evidence: 'nerfed by fifty percent',
      ideal_response: 'counter',
      explanation: 'Factual claim.',
    }).valid,
    false
  );
});

test('filterAndNormalizeCommentBatch removes repetition, enforces daily archetype, and maps IDs', () => {
  assert.equal(archetypeKeyToId('mocking_one'), 'mocking');
  assert.equal(archetypeIdToKey('dismissive'), 'dismissive_one');

  const mk = (comment: string, evidence: string, archetype = 'provocateur', ideal = 'disengage') => ({
    comment,
    eligible: true,
    negativity_type: ['provocation'],
    target: 'commenter',
    primary_tactic: 'baiting a reaction',
    archetype,
    context: 'forum bait',
    evidence,
    ideal_response: ideal,
    explanation: 'Deliberate bait meant to spark an argument; disengaging protects your focus.',
  });

  const batch = [
    mk('You always post lazy rage takes for quick attention.', 'lazy rage takes'),
    mk('You always post lazy rage takes for quick attention.', 'lazy rage takes'), // exact dupe
    mk('You always post garbage opinions here every single week.', 'garbage opinions'), // stem 2
    mk('You always post ridiculous nonsense in every reply thread.', 'ridiculous nonsense'), // stem 3 -> blocked by maxSameOpening=2
    mk('Nobody with real taste ever watches that boring show.', 'real taste ever', 'dismissive_one', 'deflect'), // wrong archetype in daily filter
  ];

  const dailyProvocateur = filterAndNormalizeCommentBatch(batch, {
    requiredArchetypeId: 'provocateur',
  });
  assert.equal(dailyProvocateur.length, 2);

  // Overused first word "imagine" capped at maxOverusedFirstWord=2
  const imagineSpam = [
    mk('Imagine crying all night over one video game patch.', 'crying all night'),
    mk('Imagine losing sleep every day over silly movie ratings.', 'losing sleep every day'),
    mk('Imagine defending that terrible neighborhood restaurant menu online today.', 'defending that terrible neighborhood'),
  ];
  assert.equal(filterAndNormalizeCommentBatch(imagineSpam).length, 2);
});

test('commentPool selects unseen comments first, rotates gracefully, and appends without shifting indices', () => {
  assert.equal(getPoolKey('casual'), 'casual');
  assert.equal(getPoolKey('daily', 'dismissive'), 'daily:dismissive');

  const mkItem = (id: string, comment: string) => ({
    id,
    comment,
    category: 'Deflect' as const,
    eligible: true,
    negativity_type: ['dismissal' as const],
    target: 'taste',
    primary_tactic: 'taste shaming',
    archetype: 'dismissive_one' as const,
    context: 'music post',
    evidence: comment.slice(0, 10),
    ideal_response: 'deflect' as const,
    explanation: 'Taste opinions do not need defense.',
  });

  const pool = [
    mkItem('1', 'Comment one about bad movie taste.'),
    mkItem('2', 'Comment two about silly shoe choices.'),
    mkItem('3', 'Comment three about dead video games.'),
    mkItem('4', 'Comment four about terrible playlists.'),
  ];

  // Excludes id=1 and id=2 -> picks 3 and 4 first
  const pick1 = selectBatchFromPool(pool, 2, { excludeIds: ['1', '2'], shuffle: false });
  assert.deepEqual(
    pick1.selected.map((x) => x.id),
    ['3', '4']
  );
  assert.equal(pick1.unseenRemaining, 0);

  // If count exceeds unseen items, fills gracefully without duplicates
  const pick2 = selectBatchFromPool(pool, 3, { excludeIds: ['1', '2'], shuffle: false });
  assert.equal(pick2.selected.length, 3);
  assert.deepEqual(pick2.selected.slice(0, 2).map((x) => x.id), ['3', '4']);

  // appendUniqueToBatch preserves original order & indices while dropping duplicates
  const appended = appendUniqueToBatch(pool.slice(0, 2), [pool[1], pool[2], pool[3]]);
  assert.deepEqual(appended.map((x) => x.id), ['1', '2', '3', '4']);

  // mergeIntoPool deduplicates by text and respects maxSize
  const merged = mergeIntoPool(pool.slice(0, 2), [mkItem('99', 'Comment one about bad movie taste.'), pool[2]], 3);
  assert.equal(merged.length, 3);
  assert.equal(merged[0].id, '99');

  assert.equal(needsPoolReplenishment(40, 80), true);
  assert.equal(needsPoolReplenishment(65, 80), false);
});

test('Scoreboard shows archer with botanical margin and General Play countdown shows harp player with cyber-circuit border', () => {
  assert.equal(
    ARCHETYPES[0].counterPersona.imageSrc,
    '/assets/aistudio/Gemini_Generated_Image_0203c99cdd3278d4_36ed00a9.webp'
  );
  assert.equal(
    CASUAL_MARGINS[0].borderImageSrc,
    '/assets/aistudio/Gemini_Generated_Image_0266fa58afb2b107_4c8affda.webp'
  );
  assert.equal(CASUAL_MARGINS[0].name, 'Novice Margin Frame');
  assert.equal(CASUAL_MARGINS[0].requiredPoints, 50);
  assert.equal(CASUAL_MARGINS[0].description, '');
  assert.ok(CASUAL_MARGINS[0].borderInset, 'Expected borderInset for Novice Margin Frame');
  assert.equal(
    FEATURED_SCOREBOARD_ARTWORK_SRC,
    '/assets/aistudio/Gemini_Generated_Image_23f175c6d6db6d28_4565c436.webp'
  );
  assert.equal(
    FEATURED_SCOREBOARD_BORDER_SRC,
    '/assets/aistudio/Gemini_Generated_Image_858705645fa4ceb1_caf8a4b4.webp'
  );
  assert.deepEqual(FEATURED_SCOREBOARD_BORDER_INSET, {
    top: '10%',
    right: '10%',
    bottom: '7.5%',
    left: '10%',
    radius: '6%',
  });

  assert.equal(
    CASUAL_COUNTDOWN_ARTWORK_SRC,
    '/assets/aistudio/Gemini_Generated_Image_916d8da3a546eef4_2f507195.webp'
  );
  assert.equal(
    CASUAL_COUNTDOWN_BORDER_SRC,
    '/assets/aistudio/Gemini_Generated_Image_8ba640dd0c8fc762_dfdb4ba4.webp'
  );
  assert.ok(CASUAL_COUNTDOWN_BORDER_INSET);
  assert.equal(CASUAL_COUNTDOWN_BORDER_INSET.top, '5%');
  assert.equal(CASUAL_COUNTDOWN_BORDER_INSET.bottom, '5%');

  assert.equal(
    DAILY_COUNTDOWN_BORDER_SRC,
    '/assets/aistudio/Gemini_Generated_Image_f9823a46c755411d_1bfd092b.webp'
  );
  assert.equal(DAILY_COUNTDOWN_BORDER_INSET.top, '13%');
  assert.equal(DAILY_COUNTDOWN_BORDER_INSET.bottom, '10%');
  assert.equal(
    DAILY_COUNTDOWN_ARTWORKS.dismissive?.imageSrc,
    '/assets/aistudio/Gemini_Generated_Image_500d6b45a57a8c5d_9db79cc0.webp'
  );
  assert.equal(
    DAILY_COUNTDOWN_ARTWORKS.mocking?.imageSrc,
    '/assets/aistudio/Gemini_Generated_Image_25b1db3de0d33aa2_5b9c1a89.webp'
  );
  assert.equal(
    DAILY_COUNTDOWN_ARTWORKS.personal_attacker?.imageSrc,
    '/assets/aistudio/Gemini_Generated_Image_c3f7243db8b32d9d_6276c9b4.webp'
  );
  assert.equal(
    DAILY_COUNTDOWN_ARTWORKS.goalpost_mover?.imageSrc,
    '/assets/aistudio/Gemini_Generated_Image_c3b7e3c86d5dcd78_114fb369.webp'
  );
  assert.equal(
    DAILY_COUNTDOWN_ARTWORKS.know_it_all?.imageSrc,
    '/assets/aistudio/Gemini_Generated_Image_dd935ba408659a6f_f896c1bd.webp'
  );
  assert.equal(
    DAILY_COUNTDOWN_ARTWORKS.provocateur?.imageSrc,
    '/assets/aistudio/Gemini_Generated_Image_ebaa9789f31270ef_9396d395.webp'
  );
  assert.equal(Object.keys(DAILY_COUNTDOWN_ARTWORKS).length, 6);

  const boundarykeeper = ARCHETYPES.find((a) => a.id === 'personal_attacker');
  assert.equal(boundarykeeper?.counterPersona.name, 'THE BOUNDARYSETTER');
  assert.equal(
    boundarykeeper?.counterPersona.imageSrc,
    '/assets/aistudio/Gemini_Generated_Image_fcb47404da876284_58b613da.webp'
  );

  const baitbreaker = ARCHETYPES.find((a) => a.id === 'provocateur');
  assert.equal(
    baitbreaker?.counterPersona.imageSrc,
    '/assets/aistudio/Gemini_Generated_Image_51c7c2e62f08ad33_004f5d09.webp'
  );

  const truthkeeper = ARCHETYPES.find((a) => a.id === 'know_it_all');
  assert.equal(
    truthkeeper?.counterPersona.imageSrc,
    '/assets/aistudio/Gemini_Generated_Image_e4e1edd5d8c51fdf_7eab525e.webp'
  );

  const unfazed = ARCHETYPES.find((a) => a.id === 'mocking');
  assert.equal(
    unfazed?.counterPersona.imageSrc,
    '/assets/aistudio/Gemini_Generated_Image_5cb38a8ffc6e6e9e_09d47f02.webp'
  );

  const anchor = ARCHETYPES.find((a) => a.id === 'goalpost_mover');
  assert.equal(
    anchor?.counterPersona.imageSrc,
    '/assets/aistudio/Gemini_Generated_Image_113cc8c978120545_eca5be5c.webp'
  );
  assert.equal(
    ARCHETYPES.filter((a) => a.counterPersona.imageSrc?.endsWith('.webp')).length,
    6
  );

  const competentMargin = CASUAL_MARGINS.find((m) => m.id === 'margin_vapor');
  assert.ok(competentMargin, 'Expected margin_vapor to exist in CASUAL_MARGINS');
  assert.equal(competentMargin.name, 'Competent Margin Frame');
  assert.equal(competentMargin.requiredPoints, 100);
  assert.equal(competentMargin.description, '');
  assert.equal(
    competentMargin.borderImageSrc,
    '/assets/aistudio/Gemini_Generated_Image_99644e6935ce60e5_20d571d7.webp'
  );
  assert.ok(competentMargin.borderInset, 'Expected borderInset for Competent Margin Frame');

  const proficientMargin = CASUAL_MARGINS.find((m) => m.id === 'margin_sanctuary');
  assert.ok(proficientMargin, 'Expected margin_sanctuary to exist in CASUAL_MARGINS');
  assert.equal(proficientMargin.name, 'Proficient Margin Frame');
  assert.equal(proficientMargin.requiredPoints, 150);
  assert.equal(proficientMargin.description, '');
  assert.equal(
    proficientMargin.borderImageSrc,
    '/assets/aistudio/Gemini_Generated_Image_c78b7e36cff1e694_d311f3c1.webp'
  );
  assert.ok(proficientMargin.borderInset, 'Expected borderInset for Proficient Margin Frame');

  const expertMargin = CASUAL_MARGINS.find((m) => m.id === 'margin_sovereign');
  assert.ok(expertMargin, 'Expected margin_sovereign to exist in CASUAL_MARGINS');
  assert.equal(expertMargin.name, 'Expert Margin Frame');
  assert.equal(expertMargin.requiredPoints, 200);
  assert.equal(expertMargin.description, '');
  assert.equal(
    expertMargin.borderImageSrc,
    '/assets/aistudio/Gemini_Generated_Image_edb48f247fea5dda_4f4f7f3f.webp'
  );
  assert.ok(expertMargin.borderInset, 'Expected borderInset for Expert Margin Frame');
});
