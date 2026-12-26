import {
  COMMENT_ARCHETYPE_KEYS,
  IDEAL_RESPONSE_KEYS,
  MAX_COMMENT_CHARS,
  MAX_COMMENT_WORDS,
  MIN_COMMENT_WORDS,
  NEGATIVITY_TYPES,
  RESPONSE_STRATEGY_RUBRICS,
} from './constants.ts';
import type {
  ArchetypeId,
  CommentArchetypeKey,
  GeneratedComment,
  IdealResponseKey,
  NegativityType,
  ResponseCategory,
  StructuredCommentData,
} from './types.ts';

const VALID_NEGATIVITY_SET = new Set<string>(NEGATIVITY_TYPES);
const VALID_ARCHETYPE_KEY_SET = new Set<string>(COMMENT_ARCHETYPE_KEYS);
const VALID_RESPONSE_KEY_SET = new Set<string>(IDEAL_RESPONSE_KEYS);

export const ARCHETYPE_KEY_TO_ID: Record<CommentArchetypeKey, ArchetypeId> = {
  dismissive_one: 'dismissive',
  provocateur: 'provocateur',
  know_it_all: 'know_it_all',
  goalpost_mover: 'goalpost_mover',
  personal_attacker: 'personal_attacker',
  mocking_one: 'mocking',
};

export const ARCHETYPE_ID_TO_KEY: Record<ArchetypeId, CommentArchetypeKey> = {
  dismissive: 'dismissive_one',
  provocateur: 'provocateur',
  know_it_all: 'know_it_all',
  goalpost_mover: 'goalpost_mover',
  personal_attacker: 'personal_attacker',
  mocking: 'mocking_one',
};

export function archetypeKeyToId(key: CommentArchetypeKey): ArchetypeId {
  return ARCHETYPE_KEY_TO_ID[key];
}

export function archetypeIdToKey(id: ArchetypeId): CommentArchetypeKey {
  return ARCHETYPE_ID_TO_KEY[id];
}

export function toResponseCategory(idealResponse: IdealResponseKey): ResponseCategory {
  return RESPONSE_STRATEGY_RUBRICS[idealResponse].category;
}

export function toIdealResponseKey(category: ResponseCategory): IdealResponseKey {
  return category.toLowerCase() as IdealResponseKey;
}

function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’`]/g, "'")
    .replace(/[^a-z0-9'\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeContentWords(text: string): string[] {
  return normalizeForMatch(text)
    .split(' ')
    .filter((w) => w.length > 0);
}

/**
 * Verifies that `evidence` refers directly to actual wording inside `comment`.
 * Rejects invented evidence or paraphrased abstractions that aren't present.
 */
export function checkEvidenceGrounding(comment: string, evidence: string): boolean {
  const normComment = normalizeForMatch(comment);
  const normEvidence = normalizeForMatch(evidence);
  if (!normComment || !normEvidence || normEvidence.length < 3) return false;

  if (normComment.includes(normEvidence)) return true;

  const commentWords = new Set(tokenizeContentWords(normComment));
  const evidenceWords = tokenizeContentWords(normEvidence);
  if (evidenceWords.length === 0) return false;

  let matched = 0;
  for (const w of evidenceWords) {
    if (commentWords.has(w)) matched += 1;
  }

  return matched / evidenceWords.length >= 0.75;
}

const POLITE_OR_COPING_PATTERNS: RegExp[] = [
  /^(?:not engaging|i['’]?m not engaging|protecting my peace|ignoring this|muting this|let['’]?s agree to disagree)\b/i,
  /\b(?:agree to disagree|respect your opinion|you['’]?re entitled to your|thanks for sharing|happy to clarify|good point|fair enough|no worries)\b/i,
  /\b(?:as an ai|this demonstrates|example of|textbook case)\b/i,
];

export function countCommentWords(comment: string): number {
  const trimmed = comment.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

const DIRECT_PERSONAL_INSULT_PATTERN =
  /\b(?:idiot|idiots|moron|morons|stupid|dumb|loser|losers|pathetic|clown|clowns|braindead|brain-dead|delusional|worthless|trash|garbage|shut up|delete your account|log off|nobody cares about you|nobody likes you|touch grass|grow a brain|zero brains|room temp iq|no brains)\b/i;

const CRUEL_HUMILIATION_PATTERN =
  /\b(?:embarrassing|embarrass|disgusting|ugly|hideous|hate yourself|hate having|kill yourself|die|unlovable|hopeless|failure|pitiful|cringe human)\b/i;

const COMEDIC_SIMILE_PATTERN =
  /\b(?:looks?\s+like|sounds?\s+like|belong[s]?\s+in|resembles?|tastes?\s+like|built\s+like|plays?\s+like|dressed\s+like|elevator\s+music|hospital\s+shoes|dying\s+blender|strangled\s+cat|cereal\s+box|soggy\s+cardboard)\b/i;

const NEUTRAL_OR_CONSTRUCTIVE_WITHOUT_HOSTILITY: RegExp[] = [
  /^(?:the study|research|data|according to|historically|officially|actually the patch|fyi|just a heads up|you can try)\b/i,
  /^(?:i personally didn['’]?t|i personally prefer|i just don['’]?t like|i disagree with|it wasn['’]?t for me|not really my thing|not my cup of tea|just my opinion|have you tried|do you have a source|could you share|what made you)\b/i,
  /^(?:the director|the author|the dev|scientists|experts)\s+(?:literally\s+)?(?:stated|said|confirmed|wrote)\b/i,
  /^actually[,\s]+(?:the\s+)?(?:patch notes|data|record|manual|rules|stats)\b/i,
];

const HOSTILE_OR_SMUG_MARKER =
  /\b(?:sheep|gullible|clueless|wake up|do your research|learn to read|stop falling for|stop trusting|obviously|everyone knows|clearly|facts:|only a fool|only an idiot|only casuals|nobody with|nobody takes|pathetic|laughable|delusional|embarrassing|brainwashed|garbage|trash|mid|overrated|outdated|cry harder|cope|seethe|lol|lmao|bruh|bro really|imagine|skill issue|zero taste|zero literacy|real music|real cinema|real art|doesn['’]?t count)\b/i;

export function hasDisallowedNonHostileOrTemplateText(comment: string): boolean {
  const trimmed = comment.trim();
  if (trimmed.length < 12 || trimmed.length > MAX_COMMENT_CHARS) return true;

  const wordCount = countCommentWords(trimmed);
  if (wordCount < MIN_COMMENT_WORDS || wordCount > MAX_COMMENT_WORDS) return true;

  for (const pattern of POLITE_OR_COPING_PATTERNS) {
    if (pattern.test(trimmed)) return true;
  }

  return false;
}

export interface ValidationFailure {
  valid: false;
  reason: string;
}

export interface ValidationSuccess {
  valid: true;
  normalized: StructuredCommentData;
}

export type ValidationResult = ValidationSuccess | ValidationFailure;

export function normalizeNegativityTypes(raw: unknown): NegativityType[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<NegativityType>();
  const out: NegativityType[] = [];
  for (const entry of raw) {
    if (typeof entry === 'string') {
      const key = entry.trim().toLowerCase() as NegativityType;
      if (VALID_NEGATIVITY_SET.has(key) && !seen.has(key)) {
        seen.add(key);
        out.push(key);
      }
    }
  }
  return out;
}

/**
 * Enforces the strict Admission Test, 3-dimensional independent assessment,
 * self-contained evidence grounding, and Appropriate / Not-Ideal rubric rules.
 */
export function validateStructuredComment(
  raw: unknown,
  options?: { requiredArchetypeId?: ArchetypeId }
): ValidationResult {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, reason: 'Candidate is not an object.' };
  }

  const candidate = raw as Record<string, unknown>;

  if (candidate.eligible !== true) {
    return { valid: false, reason: 'Candidate marked ineligible.' };
  }

  const comment = typeof candidate.comment === 'string' ? candidate.comment.trim() : '';
  if (!comment || hasDisallowedNonHostileOrTemplateText(comment)) {
    return { valid: false, reason: 'Comment failed length, politeness, or template screening.' };
  }

  const negativity_type = normalizeNegativityTypes(candidate.negativity_type);
  if (negativity_type.length === 0) {
    return { valid: false, reason: 'No valid negativity_type provided.' };
  }

  const archetypeRaw =
    typeof candidate.archetype === 'string' ? candidate.archetype.trim().toLowerCase() : '';
  if (!VALID_ARCHETYPE_KEY_SET.has(archetypeRaw)) {
    return { valid: false, reason: `Invalid archetype "${archetypeRaw}".` };
  }
  const archetype = archetypeRaw as CommentArchetypeKey;

  if (
    options?.requiredArchetypeId &&
    archetypeKeyToId(archetype) !== options.requiredArchetypeId
  ) {
    return {
      valid: false,
      reason: `Archetype "${archetype}" does not match daily archetype "${options.requiredArchetypeId}".`,
    };
  }

  const idealRaw =
    typeof candidate.ideal_response === 'string'
      ? candidate.ideal_response.trim().toLowerCase()
      : '';
  if (!VALID_RESPONSE_KEY_SET.has(idealRaw)) {
    return { valid: false, reason: `Invalid ideal_response "${idealRaw}".` };
  }
  const ideal_response = idealRaw as IdealResponseKey;

  const target = typeof candidate.target === 'string' ? candidate.target.trim() : '';
  const primary_tactic =
    typeof candidate.primary_tactic === 'string' ? candidate.primary_tactic.trim() : '';
  const context = typeof candidate.context === 'string' ? candidate.context.trim() : '';
  const evidence = typeof candidate.evidence === 'string' ? candidate.evidence.trim() : '';
  const explanation =
    typeof candidate.explanation === 'string' ? candidate.explanation.trim() : '';
  const archetype_rationale =
    typeof candidate.archetype_rationale === 'string'
      ? candidate.archetype_rationale.trim()
      : undefined;

  if (target.length < 3 || primary_tactic.length < 4 || context.length < 5 || explanation.length < 12) {
    return { valid: false, reason: 'Missing required analytical justification fields.' };
  }

  if (!checkEvidenceGrounding(comment, evidence)) {
    return { valid: false, reason: 'Evidence phrase is not grounded in the comment text.' };
  }

  const primaryBehavior = negativity_type[0];
  const hasBehavior = (t: NegativityType) => negativity_type.includes(t);
  const hasDirectInsult = DIRECT_PERSONAL_INSULT_PATTERN.test(comment);
  const hasCruelHumiliation = CRUEL_HUMILIATION_PATTERN.test(comment);

  const hasHostileMarker =
    hasDirectInsult || hasCruelHumiliation || HOSTILE_OR_SMUG_MARKER.test(comment);
  const hasInterpersonalHostility =
    hasBehavior('mockery') ||
    hasBehavior('harassment') ||
    hasBehavior('personal_attack') ||
    hasBehavior('condescension') ||
    hasBehavior('dismissal') ||
    hasBehavior('provocation') ||
    hasBehavior('manipulation');

  // Reject neutral/polite phrasing unless clearly paired with interpersonal hostility
  for (const neutralPattern of NEUTRAL_OR_CONSTRUCTIVE_WITHOUT_HOSTILITY) {
    if (neutralPattern.test(comment) && !hasHostileMarker && !hasBehavior('personal_attack') && !hasBehavior('harassment')) {
      return {
        valid: false,
        reason: 'Comment reads like neutral trivia or ordinary discussion without clear negativity.',
      };
    }
  }

  // Misinformation alone without any hostile, manipulative, or condescending negativity is not admitted
  if (
    negativity_type.length === 1 &&
    negativity_type[0] === 'misinformation' &&
    !hasHostileMarker &&
    !hasInterpersonalHostility
  ) {
    return {
      valid: false,
      reason: 'Comment states misinformation without identifiable negativity, smugness, or manipulation.',
    };
  }

  // Dimension 3 Strict Mutual-Exclusion Rubric (eliminate layered/ambiguous hybrids):
  // 1. Direct personal insults or harassment/personal_attack ANYWHERE => ONLY "disengage"
  if (hasDirectInsult && ideal_response !== 'disengage') {
    return {
      valid: false,
      reason: `Direct personal insult must map strictly to "disengage", not "${ideal_response}".`,
    };
  }
  if (
    (hasBehavior('harassment') || hasBehavior('personal_attack')) &&
    ideal_response !== 'disengage'
  ) {
    return {
      valid: false,
      reason: `Comments with personal_attack or harassment must map strictly to "disengage", not "${ideal_response}".`,
    };
  }

  // 2. Cruel humiliation cannot be labeled lighthearted Humor or casual Deflect
  if (hasCruelHumiliation && (ideal_response === 'humor' || ideal_response === 'deflect')) {
    return {
      valid: false,
      reason: `Cruel humiliation cannot be paired with "${ideal_response}".`,
    };
  }

  // 3. Counter MUST be primarily misinformation with no mockery, provocation, personal_attack, or harassment
  if (ideal_response === 'counter') {
    if (primaryBehavior !== 'misinformation') {
      return {
        valid: false,
        reason: 'Counter requires misinformation as the primary behavior.',
      };
    }
    if (hasBehavior('mockery') || hasBehavior('provocation')) {
      return {
        valid: false,
        reason: 'Counter comment mixes mockery or provocation with misinformation (ambiguous).',
      };
    }
  }

  // 4. Deflect MUST be dry taste/preference dismissal/condescension with NO misinformation, mockery, or comedic similes
  if (ideal_response === 'deflect') {
    if (hasBehavior('misinformation')) {
      return {
        valid: false,
        reason: 'Deflect is not ideal when misinformation is present.',
      };
    }
    if (hasBehavior('mockery')) {
      return {
        valid: false,
        reason: 'Deflect comment mixes mockery (ambiguous with Humor).',
      };
    }
    if (COMEDIC_SIMILE_PATTERN.test(comment)) {
      return {
        valid: false,
        reason: 'Comedic comparison/simile belongs in Humor, not Deflect.',
      };
    }
    if (hasBehavior('provocation')) {
      return {
        valid: false,
        reason: 'Deflect comment mixes provocation (ambiguous with Disengage).',
      };
    }
  }

  // 5. Humor MUST be primarily mockery with NO misinformation or manipulation
  if (ideal_response === 'humor') {
    if (primaryBehavior !== 'mockery') {
      return {
        valid: false,
        reason: 'Humor requires mockery as the primary behavior.',
      };
    }
    if (hasBehavior('misinformation')) {
      return {
        valid: false,
        reason: 'Humor is not ideal when misinformation is present.',
      };
    }
    if (hasBehavior('manipulation')) {
      return {
        valid: false,
        reason: 'Humor cannot be paired with manipulation.',
      };
    }
  }

  // 6. Disengage should reflect real boundary/attack/bait/manipulation, not pure misinformation or pure dry taste-shaming
  if (ideal_response === 'disengage') {
    if (primaryBehavior === 'misinformation') {
      return {
        valid: false,
        reason: 'Pure misinformation without personal attack belongs in Counter, not Disengage.',
      };
    }
    const hasDisengageSignal =
      hasDirectInsult ||
      hasCruelHumiliation ||
      hasBehavior('personal_attack') ||
      hasBehavior('harassment') ||
      hasBehavior('provocation') ||
      hasBehavior('manipulation');
    if (!hasDisengageSignal) {
      return {
        valid: false,
        reason: 'Disengage requires personal attack, harassment, provocation, or bad-faith manipulation.',
      };
    }
  }

  return {
    valid: true,
    normalized: {
      comment,
      eligible: true,
      negativity_type,
      target,
      primary_tactic,
      archetype,
      ...(archetype_rationale ? { archetype_rationale } : {}),
      context,
      evidence,
      ideal_response,
      explanation,
    },
  };
}

function jaccardSimilarity(aWords: Set<string>, bWords: Set<string>): number {
  if (aWords.size === 0 || bWords.size === 0) return 0;
  let intersection = 0;
  for (const w of aWords) {
    if (bWords.has(w)) intersection += 1;
  }
  const union = aWords.size + bWords.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

const OVERUSED_FIRST_WORDS = new Set([
  'imagine',
  'bro',
  'seriously',
  'literally',
  'nobody',
  'actually',
  'only',
  'still',
  'real',
  'true',
]);

/**
 * Validates candidates and applies strict exact-duplicate, 3-word opening stem cap,
 * overused single-word opener cap, and near-duplicate Jaccard similarity filtering
 * so batches feel natural and varied.
 */
export function filterAndNormalizeCommentBatch(
  candidates: unknown[],
  options?: {
    requiredArchetypeId?: ArchetypeId;
    maxSameOpening?: number;
    maxOverusedFirstWord?: number;
    maxJaccardSimilarity?: number;
  }
): StructuredCommentData[] {
  const maxSameOpening = options?.maxSameOpening ?? 2;
  const maxOverusedFirstWord = options?.maxOverusedFirstWord ?? 2;
  const maxJaccardSimilarity = options?.maxJaccardSimilarity ?? 0.68;

  const seenComments = new Set<string>();
  const openingCounts = new Map<string, number>();
  const firstWordCounts = new Map<string, number>();
  const acceptedTokenSets: Set<string>[] = [];
  const accepted: StructuredCommentData[] = [];

  for (const candidate of candidates) {
    const res = validateStructuredComment(candidate, {
      requiredArchetypeId: options?.requiredArchetypeId,
    });
    if (!res.valid) continue;

    const norm = normalizeForMatch(res.normalized.comment);
    if (seenComments.has(norm)) continue;

    const words = tokenizeContentWords(norm);
    const openingStem = words.slice(0, Math.min(3, words.length)).join(' ');
    const currentStemCount = openingCounts.get(openingStem) ?? 0;
    if (openingStem && currentStemCount >= maxSameOpening) {
      continue;
    }

    const firstWord = words[0] ?? '';
    const currentFirstCount = firstWordCounts.get(firstWord) ?? 0;
    if (OVERUSED_FIRST_WORDS.has(firstWord) && currentFirstCount >= maxOverusedFirstWord) {
      continue;
    }

    const tokenSet = new Set(words);
    const isNearDuplicate = acceptedTokenSets.some(
      (existing) => jaccardSimilarity(tokenSet, existing) >= maxJaccardSimilarity
    );
    if (isNearDuplicate) continue;

    seenComments.add(norm);
    if (openingStem) {
      openingCounts.set(openingStem, currentStemCount + 1);
    }
    if (firstWord && OVERUSED_FIRST_WORDS.has(firstWord)) {
      firstWordCounts.set(firstWord, currentFirstCount + 1);
    }
    acceptedTokenSets.push(tokenSet);
    accepted.push(res.normalized);
  }

  return accepted;
}

export function toGeneratedComment(
  item: StructuredCommentData,
  id: string
): GeneratedComment {
  return {
    id,
    ...item,
    category: toResponseCategory(item.ideal_response),
    why: item.explanation,
  };
}
