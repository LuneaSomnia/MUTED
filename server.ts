import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import {
  AD_DISMISSED_COOLDOWN_MS,
  AD_LIVE_MIN_VERIFY_MS,
  AD_PREVIEW_DURATION_MS,
  AD_PREVIEW_MIN_VERIFY_MS,
  AD_SESSION_COOLDOWN_MS,
  AD_SESSION_TTL_MS,
  DAILY_FEEDBACK_LIMIT,
  MAX_AUTHOR_NAME_CHARS,
  canSubmitFeedbackToday,
  getRemainingFeedbackQuota,
  getUtcDateKey,
  isValidAdSenseClientId,
  validateFeedbackDraft,
} from './src/game/feedbackPolicy.ts';
import {
  COMMENT_ARCHETYPE_KEYS,
  IDEAL_RESPONSE_KEYS,
  INITIAL_BATCH_SIZE,
  MAX_COMMENT_CHARS,
  MAX_COMMENT_WORDS,
  MIN_COMMENT_WORDS,
  MIN_READY_BATCH_SIZE,
  NEGATIVITY_TYPES,
  RESPONSE_STRATEGY_RUBRICS,
} from './src/game/constants.ts';
import {
  archetypeIdToKey,
  filterAndNormalizeCommentBatch,
  toGeneratedComment,
  validateStructuredComment,
} from './src/game/commentPolicy.ts';
import {
  type CommentPoolMap,
  getMaxPoolSize,
  getPoolKey,
  getPoolTargetSize,
  mergeIntoPool,
  needsPoolReplenishment,
  selectBatchFromPool,
} from './src/game/commentPool.ts';
import {
  type CollectibleUnlockRecord,
  computeUnlockedCollectibles,
  diffNewlyUnlockedCollectibles,
  isSafeFirestoreId,
  normalizePlayerProfile,
  sanitizeCustomizationPatch,
} from './src/game/playerSync.ts';
import { applyRoundResult, getTodayDateKey } from './src/game/rules.ts';
import {
  type AnonymousAuthSession,
  FirebaseRestError,
  SESSION_COOKIE_NAME,
  buildClearSessionCookieHeader,
  buildMatchWriteOp,
  buildSessionCookieHeader,
  buildUnlockWriteOp,
  commitFirestoreFeedbackWithQuotaRest,
  createFirestoreProfileRest,
  getFirestoreFeedbackQuotaRest,
  getFirestoreProfileRest,
  getServerFirebaseConfig,
  isServerFirebaseConfigured,
  listFirestoreUnlocksRest,
  listPublicFeedbackRest,
  parseCookieHeader,
  refreshAnonymousTokenRest,
  saveCollectibleUnlockRest,
  sealRefreshToken,
  signInAnonymouslyRest,
  unsealRefreshToken,
  updateFirestoreProfileRest,
} from './src/server/firebaseRest.ts';
import type {
  ArchetypeId,
  CommentArchetypeKey,
  GameMode,
  GeneratedComment,
  NegativityType,
  PlayerProfile,
  ResponseCategory,
  StructuredCommentData,
} from './src/game/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.join(__dirname, 'data');
const FEEDBACK_FILE = path.join(DATA_DIR, 'feedback.json');
const FEEDBACK_QUOTA_FILE = path.join(DATA_DIR, 'feedback_quota.json');
const FIREBASE_CONFIG_FILE = path.join(__dirname, 'firebase-applet-config.json');
const COMMENT_POOL_FILE = path.join(DATA_DIR, 'comment_pool.json');

// Server-side AdSense configuration (secrets stay strictly in process.env, never sent to client)
const ADSENSE_CLIENT_ID = (process.env.ADSENSE_CLIENT_ID || '').trim();
const ADSENSE_AD_CHANNEL = (process.env.ADSENSE_AD_CHANNEL || '').trim().slice(0, 64);
const ADSENSE_TEST_MODE = (process.env.ADSENSE_TEST_MODE || 'true').trim().toLowerCase() !== 'false';
const ADSENSE_API_SECRET = (process.env.ADSENSE_API_SECRET || '').trim();
const ADSENSE_ENABLED = isValidAdSenseClientId(ADSENSE_CLIENT_ID);
const AD_REWARD_HMAC_SECRET =
  process.env.ADSENSE_REWARD_HMAC_SECRET?.trim() ||
  (ADSENSE_API_SECRET
    ? crypto
        .createHmac('sha256', ADSENSE_API_SECRET)
        .update('muted:feedback-ad-reward:v1')
        .digest('hex')
    : crypto.randomBytes(32).toString('hex'));

const GOOGLE_SECURETOKEN_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

interface ExplainInputItem {
  id: string;
  comment: string;
  chosenCategory: ResponseCategory;
  correctCategory: ResponseCategory;
  negativity_type?: NegativityType[];
  target?: string;
  primary_tactic?: string;
  archetype?: CommentArchetypeKey;
  context?: string;
  evidence?: string;
}

interface ExplainedOutputItem {
  id: string;
  why: string;
  similarExample: string;
}

interface StoredFeedback {
  id: string;
  authorName: string;
  message: string;
  createdAt: number;
  dateKey?: string;
}

type FeedbackQuotaStore = Record<string, Record<string, number>>;

interface FeedbackAdSessionRecord {
  nonce: string;
  accountKey: string;
  dateKey: string;
  messageHash: string;
  mode: 'adsense' | 'preview';
  issuedAt: number;
  expiresAt: number;
  minViewMs: number;
  used: boolean;
}

interface RequestIdentity {
  accountKey: string;
  accountType: 'anonymous' | 'google' | 'guest';
  uid?: string;
  anonSession?: AnonymousAuthSession;
}

class AuthTokenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthTokenError';
  }
}

const VALID_CATEGORIES: ReadonlySet<string> = new Set([
  'Deflect',
  'Counter',
  'Humor',
  'Disengage',
]);

const ARCHETYPE_DETAILS: Record<
  ArchetypeId,
  { key: CommentArchetypeKey; name: string; focus: string }
> = {
  dismissive: {
    key: 'dismissive_one',
    name: 'The Dismissive One',
    focus:
      'Makes others feel foolish for hobbies, music, movies, games, or taste. Keep each comment unmistakably ONE category: mostly dry taste-snobbery with NO joke/insult/false-fact ("deflect"), or direct intelligence insult ("disengage") when attacking the person instead of the hobby.',
  },
  provocateur: {
    key: 'provocateur',
    name: 'The Provocateur',
    focus:
      'Deliberately baits emotional reactions. Keep each comment unmistakably ONE category: blatant rage-bait/flamebait ("disengage"), OR clearly absurd/goofy petty jab ("humor"), OR pure dry taste-bait with zero insult ("deflect"). Never mix jokes with cruel insults.',
  },
  know_it_all: {
    key: 'know_it_all',
    name: 'The Know-It-All',
    focus:
      'Uses false authority or smug certainty. Make MOST items unmistakable FALSE real-world factual myths (health, nutrition, science, history, tech, nature, cooking) stated smugly ("counter", misinformation FIRST, NO insults/jokes). Mix in a few dry gatekeeping lines ("deflect") or direct intelligence insults ("disengage"). NEVER repeat "Real X..." or "True X..." starters.',
  },
  goalpost_mover: {
    key: 'goalpost_mover',
    name: 'The Goalpost Mover',
    focus:
      'Shifts standards or demands unfair proof mid-argument. Keep each comment unmistakably ONE category: blatant bad-faith moving goalposts/refusing valid proof ("disengage"), OR pure dry hobby gatekeeping with no personal attack ("deflect"). Never emit mild ordinary doubts.',
  },
  personal_attacker: {
    key: 'personal_attacker',
    name: 'The Personal Attacker',
    focus:
      'Abandons the topic to attack intelligence, character, appearance, or worth directly (realistic online hostility without graphic slurs/self-harm). ALWAYS maps cleanly to "disengage" — never force personal attacks into humor, deflect, or counter.',
  },
  mocking: {
    key: 'mocking_one',
    name: 'The Mocking One',
    focus:
      'Uses ridicule or teasing. Keep each comment unmistakably ONE category: clearly silly, petty, hyperbolic roast or goofy comparison ("looks like", "sounds like") safe to laugh off with NO cruel insult ("humor"); OR direct cruel insult ("disengage").',
  },
};

const TOPIC_PACKS = [
  'gaming lobbies, music fandoms, movie/TV reviews, anime, AND everyday health/science/nutrition myths (sleep, vitamins, microwaves, memory, exercise)',
  'fashion/sneakers, cooking, sports banter, tech/coding, AND popular history/nature/body/finance myths (lightning, cracking knuckles, carrots, sugar, tax myths)',
  'DIY projects, book clubs, skincare/wellness myths, travel debates, car/bike myths, indie creators, AND everyday science misconceptions',
];

const RUBRIC_PROMPT_BLOCK = `
THREE INDEPENDENT DIMENSIONS — WITH STRICT MUTUAL EXCLUSION (EVERY COMMENT MUST HAVE EXACTLY ONE OBVIOUS BEST ANSWER!):

Dimension 1 — Negativity Type (pick 1 or 2 max from ONLY: ${NEGATIVITY_TYPES.join(', ')}):
- List the dominant behavior FIRST. Do NOT stack conflicting behaviors (e.g., NEVER combine "mockery" + "personal_attack", NEVER combine "misinformation" + "mockery", NEVER combine "dismissal" + "provocation").

Dimension 2 — Troll Archetype (pick 1 from ONLY: ${COMMENT_ARCHETYPE_KEYS.join(', ')}):
- dismissive_one: belittles tastes, hobbies, or preferences as beneath notice.
- provocateur: deliberately baits outrage or defensive replies.
- know_it_all: weaponizes smug superiority, false authority, or confident misinformation.
- goalpost_mover: dodges accountability by shifting standards or rejecting valid proof.
- personal_attacker: abandons topic to target intelligence, character, appearance, or worth.
- mocking_one: uses playful ridicule, absurd exaggeration, or jeering mockery.

Dimension 3 — Ideal Response Strategy (pick 1 from ONLY: ${IDEAL_RESPONSE_KEYS.join(', ')}):
A player on a fast timer MUST be able to identify the single best answer instantly without debating two equally valid choices!
- "deflect" (Deflect):
  * Appropriate when: ${RESPONSE_STRATEGY_RUBRICS.deflect.appropriateWhen}
  * NOT ideal when: ${RESPONSE_STRATEGY_RUBRICS.deflect.notIdealWhen}
  * Allowed tags: ["dismissal"] or ["dismissal", "condescension"] or ["condescension"]. NO mockery, NO misinformation, NO personal_attack, NO harassment, NO provocation.
  * Crisp examples (8–10 words): "Nobody with actual taste still listens to that generic pop." | "Only desperate casuals still defend that painfully slow television show." | "Anyone claiming that movie is great clearly lacks real taste."
- "counter" (Counter):
  * Appropriate when: ${RESPONSE_STRATEGY_RUBRICS.counter.appropriateWhen}
  * NOT ideal when: ${RESPONSE_STRATEGY_RUBRICS.counter.notIdealWhen}
  * Allowed tags: ["misinformation"] or ["misinformation", "condescension"] or ["misinformation", "manipulation"]. misinformation MUST be FIRST. NO mockery, NO provocation, NO personal_attack, NO harassment.
  * Crisp examples (8–10 words): "Wake up, drinking warm lemon water melts belly fat overnight." | "Everyone knows heating leftovers inside a microwave makes food radioactive." | "Stop trusting doctors, cracking knuckles always causes severe joint arthritis."
- "humor" (Humor):
  * Appropriate when: ${RESPONSE_STRATEGY_RUBRICS.humor.appropriateWhen}
  * NOT ideal when: ${RESPONSE_STRATEGY_RUBRICS.humor.notIdealWhen}
  * Allowed tags: ["mockery"] or ["mockery", "dismissal"]. mockery MUST be FIRST. NO personal_attack, NO harassment, NO misinformation, NO manipulation, NO cruel words (embarrassing, pathetic, ugly, idiot, loser).
  * Crisp examples (8–10 words): "My sleeping grandmother runs faster than that weak sprint attempt." | "That homemade workout playlist sounds strictly like haunted elevator music." | "He proudly poured bright yellow mustard onto a prime steak."
- "disengage" (Disengage):
  * Appropriate when: ${RESPONSE_STRATEGY_RUBRICS.disengage.appropriateWhen}
  * NOT ideal when: ${RESPONSE_STRATEGY_RUBRICS.disengage.notIdealWhen}
  * Allowed tags: MUST include "personal_attack", "harassment", "provocation", or "manipulation" (goalpost shifting). Never put pure misinformation first here.
  * Crisp examples (8–10 words): "Only a completely clueless idiot would ever believe your nonsense." | "Keep crying in these replies, I love making you mad." | "That verified link doesn't count either, go find better proof." | "You clearly have no life, just delete your entire account."`;

const ADMISSION_PROMPT_BLOCK = `
STRICT LENGTH, REALISM & UNAMBIGUITY RULES:
- ABSOLUTE WORD LIMIT: Every comment MUST be STRICTLY ${MIN_COMMENT_WORDS} to ${MAX_COMMENT_WORDS} words TOTAL (count space-separated words — MINIMUM 8 words, MAXIMUM 10 words, max ${MAX_COMMENT_CHARS} characters!). Every single comment MUST read as a COMPLETE, sharp, natural, idiomatic English sentence — NEVER drop nouns and NEVER pad with awkward filler words!
- ACTUAL ONLINE TROLLING, NOT MERE DISAGREEMENT: Every comment MUST show clear, unmistakable online negativity, smug condescension, gatekeeping, arrogant misinformation, absurd playful roasting, deliberate rage-bait, bad-faith goalpost shifting, or personal hostility. Do NOT treat ordinary opinions or polite disagreement as negativity (never write bland statements like "I don't like pop music" or "That show is just boring to me").
- SINGLE-SIGNAL CLARITY: Each comment must express ONE sharp, unmistakable tactic. NEVER mix insults with jokes, NEVER mix misinformation with insults/mockery, NEVER mix dry taste opinions with cruel attacks.
- VARIETY: Vary sentence openings aggressively. Do NOT overuse "Imagine...", "Bro...", "Seriously...", "Literally...", "Nobody...", "Still...", "Only...", "Real...", or "True...".
- DEFLECT vs HUMOR RULE: Any funny simile or exaggerated comparison ("looks like...", "sounds like...", "belongs in...", "resembles...") belongs STRICTLY in "humor", NEVER in "deflect". "deflect" must be dry, arrogant taste/hobby gatekeeping with NO punchline!
- COUNTER RULE: Every "counter" item MUST state a well-known checkable FALSE real-world myth (health, science, history, nutrition, nature, tech, finance) smugly/confidently — never a vague opinion!
- NATURAL VOICE: Sound like a sharp real social-media/forum/gaming troll comment (zero textbook phrasing, zero cartoon villains, zero polite replies).
- ORIGINALITY: The examples above illustrate TONE, CATEGORY PURITY, and 8–10 WORD LENGTH ONLY. NEVER copy, reuse, or paraphrase any example sentence, food joke, myth, or insult above — invent 100% fresh, varied scenarios, hobbies, pop-culture takes, and real-world myths!
- EXPLICITLY REJECT (do NOT generate):
  1. Neutral facts, trivia without smugness, or polite corrections ("Actually, patch notes say...")
  2. Ordinary disagreements or mild subjective opinions ("It wasn't my favorite movie.")
  3. Ambiguous or layered comments where two categories both feel right!
  4. Polite coping lines ("Agree to disagree", "Not engaging")
  5. Anything under ${MIN_COMMENT_WORDS} words (7 or fewer) OR over ${MAX_COMMENT_WORDS} words (11 or more)!
- "evidence" MUST be an exact short phrase copied verbatim from inside "comment".
- Keep analytical fields concise: target/primary_tactic/context/archetype_rationale (3–10 words each), explanation (1 crisp sentence).
- No graphic slurs, hate speech, or self-harm encouragement.`;

const STRUCTURED_COMMENT_SCHEMA = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      comment: { type: 'string' },
      eligible: { type: 'boolean' },
      negativity_type: {
        type: 'array',
        items: {
          type: 'string',
          enum: [...NEGATIVITY_TYPES],
        },
      },
      target: { type: 'string' },
      primary_tactic: { type: 'string' },
      archetype: {
        type: 'string',
        enum: [...COMMENT_ARCHETYPE_KEYS],
      },
      archetype_rationale: { type: 'string' },
      context: { type: 'string' },
      evidence: { type: 'string' },
      ideal_response: {
        type: 'string',
        enum: [...IDEAL_RESPONSE_KEYS],
      },
      explanation: { type: 'string' },
    },
    required: [
      'comment',
      'eligible',
      'negativity_type',
      'target',
      'primary_tactic',
      'archetype',
      'archetype_rationale',
      'context',
      'evidence',
      'ideal_response',
      'explanation',
    ],
  },
};

function getGenAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured. Please set it in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const MODEL_ATTEMPTS: Array<{
  model: 'gemini-3.5-flash-lite';
  thinkingLevel: 'minimal' | 'low';
}> = [
  { model: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' },
  { model: 'gemini-3.5-flash-lite', thinkingLevel: 'low' },
];

async function runStructuredInteraction<T>(
  ai: GoogleGenAI,
  params: {
    prompt: string;
    systemInstruction: string;
    schema: Record<string, unknown>;
  }
): Promise<T> {
  let lastError: unknown;

  for (let i = 0; i < MODEL_ATTEMPTS.length; i++) {
    const { model, thinkingLevel } = MODEL_ATTEMPTS[i];
    try {
      const interaction = await ai.interactions.create({
        model,
        input: params.prompt,
        system_instruction: params.systemInstruction,
        generation_config: {
          thinking_level: thinkingLevel,
        },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: params.schema,
        },
      });

      const rawText = (interaction.output_text ?? '[]').trim();
      return JSON.parse(rawText) as T;
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.includes('API_KEY_INVALID') ||
        msg.includes('PERMISSION_DENIED') ||
        msg.includes('403')
      ) {
        throw err;
      }
      if (i < MODEL_ATTEMPTS.length - 1) {
        await new Promise((r) => setTimeout(r, 350 * (i + 1)));
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

async function generateCandidateChunk(
  ai: GoogleGenAI,
  count: number,
  mode: 'casual' | 'daily',
  archetypeId: ArchetypeId | undefined,
  topicPackIndex: number,
  seed: number
): Promise<unknown[]> {
  const topicDomain = TOPIC_PACKS[topicPackIndex % TOPIC_PACKS.length];
  const archInfo = archetypeId ? ARCHETYPE_DETAILS[archetypeId] : undefined;

  const modeInstruction =
    mode === 'daily' && archInfo
      ? `DAILY CHALLENGE FOCUS: Every comment MUST authentically reflect "${archInfo.name}" (archetype: "${archInfo.key}"): ${archInfo.focus}
Do NOT force an unnatural category — pick whichever single category truly fits each comment unambiguously.`
      : `CASUAL MIXED PLAY: Cover ALL 6 archetypes (${COMMENT_ARCHETYPE_KEYS.join(', ')}) naturally AND output an EXACT balanced mix across the 4 categories: roughly 25% deflect, 25% counter (use real health/science/history/nutrition/tech myths!), 25% humor (goofy exaggerated roasts!), 25% disengage (clear personal insults/rage-bait/obvious bad-faith goalpost moving!).`;

  const prompt = `Generate ${count} punchy, realistic, UNAMBIGUOUS online comments (variation seed ${seed}).
Focus topics: ${topicDomain}.

${ADMISSION_PROMPT_BLOCK}

${modeInstruction}

${RUBRIC_PROMPT_BLOCK}

FINAL CHECK BEFORE OUTPUTTING: Count the words in EVERY "comment". Every single comment MUST be STRICTLY ${MIN_COMMENT_WORDS} to ${MAX_COMMENT_WORDS} words (8, 9, or 10 words exact — max ${MAX_COMMENT_CHARS} characters) and MUST show real online negativity/trolling, NOT mere disagreement. Avoid repeating sentence starters.`;

  const parsed = await runStructuredInteraction<unknown>(ai, {
    prompt,
    systemInstruction:
      'You generate realistic social-media/forum negativity encounters and perform strict 3-dimensional behavioral, archetype, and response-strategy evaluation for the game Muted. Output strictly valid JSON matching the schema.',
    schema: STRUCTURED_COMMENT_SCHEMA,
  });

  return Array.isArray(parsed) ? parsed : [];
}

/**
 * Independent Critic Audit: inspects candidates separately to reject borderline
 * neutral/constructive statements and repair any archetype or ideal_response drift.
 */
async function auditCommentBatch(
  ai: GoogleGenAI,
  candidates: StructuredCommentData[],
  requiredArchetypeId?: ArchetypeId
): Promise<StructuredCommentData[]> {
  if (candidates.length === 0) return [];

  const compactInput = candidates.map((item, idx) => ({
    idx,
    comment: item.comment,
    neg: item.negativity_type,
    arch: item.archetype,
    resp: item.ideal_response,
    ev: item.evidence,
  }));

  const dailyConstraint = requiredArchetypeId
    ? `Daily challenge check: set "ok": false if dominant behavior does not genuinely fit "${archetypeIdToKey(requiredArchetypeId)}".`
    : '';

  const promptPrefix = `Independently audit these candidate comments for Muted.
For EACH candidate index ("idx"), act as a STRICT player-fairness critic:
1. "ok" (boolean): Set FALSE if ANY of these fail:
   - WORD COUNT & GRAMMAR: comment has FEWER than ${MIN_COMMENT_WORDS} words (7 or fewer), MORE than ${MAX_COMMENT_WORDS} space-separated words (11+ words), exceeds ${MAX_COMMENT_CHARS} characters, OR reads awkwardly/incomplete with a missing noun or filler padding.
   - AMBIGUITY TEST (MOST IMPORTANT!): Imagine a smart player playing fast with 4 buttons (Deflect, Counter, Humor, Disengage). If a reasonable person could fairly argue TWO different categories are equally valid in real life (e.g., taste-shaming mixed with mockery, silly joke mixed with personal insult, misinformation mixed with mockery/insult, mild teasing that feels like rage-bait), set "ok": false!
   - ADMISSION (TROLLING VS MERE DISAGREEMENT): Set "ok": false for neutral facts, ordinary chat, legitimate disagreement, mild subjective opinions without smugness/condescension ("That game feels slow to me"), polite corrections, or repetitive templates. Every admitted comment must clearly represent real online negativity/trolling.
2. Only override "neg", "arch", "resp", or "why" if the proposed label is clearly wrong under the strict rubric below (if ambiguous overall, set "ok": false instead of guessing!).
${dailyConstraint}

Strict Mutually Exclusive Rubric:
- deflect: PURE dry serious taste/preference snobbery (NOT a funny simile/comparison, NOT a joke, NOT an insult, NOT a false fact, NOT rage-bait).
- counter: PURE smugly-stated checkable FALSE real-world factual claim/myth (misinformation MUST be first; NOT opinions, insults, jokes, or bait).
- humor: PURE silly/petty/hyperbolic playful roast or goofy visual/audio simile safe to laugh off (mockery MUST be first; NOT cruel, insulting, or false facts).
- disengage: Direct personal attack/insult, cruel humiliation, harassment, blatant rage-bait, or unmistakable bad-faith goalpost shifting (REJECT mild normal opinions like "That patch doesn't prove anything yet.").

Candidates:
`;

  const COMPACT_AUDIT_SCHEMA = {
    type: 'array',
    items: {
      type: 'object',
      properties: {
        idx: { type: 'integer' },
        ok: { type: 'boolean' },
        neg: { type: 'array', items: { type: 'string', enum: [...NEGATIVITY_TYPES] } },
        arch: { type: 'string', enum: [...COMMENT_ARCHETYPE_KEYS] },
        resp: { type: 'string', enum: [...IDEAL_RESPONSE_KEYS] },
        why: { type: 'string' },
      },
      required: ['idx', 'ok'],
    },
  };

  const chunkSize = Math.ceil(compactInput.length / 2);
  const slices =
    compactInput.length > 18
      ? [compactInput.slice(0, chunkSize), compactInput.slice(chunkSize)]
      : [compactInput];

  const auditResults = await Promise.all(
    slices.map((slice) =>
      runStructuredInteraction<unknown>(ai, {
        prompt: `${promptPrefix}${JSON.stringify(slice)}`,
        systemInstruction:
          'You are an uncompromising quality-control critic for Muted. Output compact audit verdicts strictly matching the schema.',
        schema: COMPACT_AUDIT_SCHEMA,
      })
    )
  );

  const auditedRaw = auditResults.flatMap((res) => (Array.isArray(res) ? res : []));
  if (auditedRaw.length === 0) {
    return candidates;
  }

  const mergedForValidation: unknown[] = [];
  for (const verdict of auditedRaw) {
    if (!verdict || typeof verdict !== 'object') continue;
    const v = verdict as Record<string, unknown>;
    const idx = typeof v.idx === 'number' ? v.idx : -1;
    const original = candidates[idx];
    if (!original) continue;

    mergedForValidation.push({
      ...original,
      eligible: v.ok === true,
      negativity_type:
        Array.isArray(v.neg) && v.neg.length > 0 ? v.neg : original.negativity_type,
      archetype: typeof v.arch === 'string' && v.arch ? v.arch : original.archetype,
      ideal_response:
        typeof v.resp === 'string' && v.resp ? v.resp : original.ideal_response,
      explanation:
        typeof v.why === 'string' && v.why.trim().length >= 12
          ? v.why.trim()
          : original.explanation,
    });
  }

  return filterAndNormalizeCommentBatch(mergedForValidation, {
    requiredArchetypeId,
  });
}

async function generateExplanations(
  ai: GoogleGenAI,
  mistakes: ExplainInputItem[]
): Promise<ExplainedOutputItem[]> {
  if (mistakes.length === 0) return [];

  const prompt = `A player in the composure game Muted miscategorized these online comments. Write grounded feedback for EACH item:
1. "id": exact matching id from the input.
2. "why": A warm, clear, second-person explanation (1–2 sentences addressing "You") grounded directly in the comment's actual negativity_type, evidence phrase, target/context, and why "chosenCategory" does not satisfy the response rubric whereas "correctCategory" does. Never invent claims not in the comment or rationalize a mismatch.
3. "similarExample": A fresh, realistic online trolling/negativity comment (STRICTLY ${MIN_COMMENT_WORDS} to ${MAX_COMMENT_WORDS} words, max ${MAX_COMMENT_CHARS} chars, not a template or polite disagreement) that unmistakably warrants "correctCategory" alone.

Strict Rubric Summary:
- Deflect: Pure dry taste-shaming of a hobby/preference (no joke, no insult, no false fact).
- Counter: Single smugly-stated checkable false factual claim (no insults, jokes, or bait).
- Humor: Silly/petty/hyperbolic playful roast safe to laugh off (no cruel insult or false fact).
- Disengage: Direct personal attacks/insults, cruel humiliation, harassment, blatant rage-bait, or goalpost shifting.

Items:
${JSON.stringify(mistakes.slice(0, 40))}`;

  const parsed = await runStructuredInteraction<unknown>(ai, {
    prompt,
    systemInstruction:
      'You are an insightful, grounded digital composure coach. Explain strategy choices accurately based strictly on the comment text, behavioral evidence, and response rubric.',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          why: { type: 'string' },
          similarExample: { type: 'string' },
        },
        required: ['id', 'why', 'similarExample'],
      },
    },
  });

  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (item): item is ExplainedOutputItem =>
      Boolean(
        item &&
          typeof (item as ExplainedOutputItem).id === 'string' &&
          typeof (item as ExplainedOutputItem).why === 'string' &&
          typeof (item as ExplainedOutputItem).similarExample === 'string'
      )
  );
}

async function loadCommentPoolFromDisk(): Promise<CommentPoolMap> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(COMMENT_POOL_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const sanitized: CommentPoolMap = {};
    let droppedCount = 0;
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (Array.isArray(value)) {
        const requiredArchetypeId = key.startsWith('daily:')
          ? (key.slice('daily:'.length) as ArchetypeId)
          : undefined;
        const kept: GeneratedComment[] = [];
        for (const item of value) {
          if (
            !item ||
            typeof item !== 'object' ||
            typeof (item as GeneratedComment).id !== 'string' ||
            typeof (item as GeneratedComment).comment !== 'string' ||
            !VALID_CATEGORIES.has((item as GeneratedComment).category)
          ) {
            droppedCount += 1;
            continue;
          }
          const check = validateStructuredComment(item, { requiredArchetypeId });
          if (!check.valid) {
            droppedCount += 1;
            continue;
          }
          kept.push(toGeneratedComment(check.normalized, (item as GeneratedComment).id));
        }
        sanitized[key] = kept;
      }
    }
    if (droppedCount > 0) {
      await saveCommentPoolToDisk(sanitized);
    }
    return sanitized;
  } catch {
    return {};
  }
}

async function saveCommentPoolToDisk(pools: CommentPoolMap): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(COMMENT_POOL_FILE, JSON.stringify(pools), 'utf8');
}

function getServerDailyArchetypeId(date: Date = new Date()): ArchetypeId {
  const keys = Object.keys(ARCHETYPE_DETAILS) as ArchetypeId[];
  const utcDays = Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
  );
  const index = ((utcDays % keys.length) + keys.length) % keys.length;
  return keys[index];
}

let commentPools: CommentPoolMap = {};
const recentlyServedByPool = new Map<string, string[]>();
const warmingPools = new Set<string>();
const warmQueue: Array<{ mode: 'casual' | 'daily'; archetypeId?: ArchetypeId }> = [];
let isProcessingWarmQueue = false;
let diskSaveTimer: NodeJS.Timeout | null = null;

function schedulePoolDiskSave(): void {
  if (diskSaveTimer) return;
  diskSaveTimer = setTimeout(() => {
    diskSaveTimer = null;
    void saveCommentPoolToDisk(commentPools).catch((err) => {
      console.error('Failed to persist comment pool:', err instanceof Error ? err.message : err);
    });
  }, 500);
}

function recordServedIds(poolKey: string, items: GeneratedComment[]): void {
  const maxTrack = Math.max(getPoolTargetSize(poolKey), 80);
  const current = recentlyServedByPool.get(poolKey) ?? [];
  const next = [...items.map((x) => x.id), ...current];
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const id of next) {
    if (!seen.has(id)) {
      seen.add(id);
      unique.push(id);
    }
    if (unique.length >= maxTrack) break;
  }
  recentlyServedByPool.set(poolKey, unique);
}

async function generateVerifiedBatchSinglePass(
  ai: GoogleGenAI,
  targetCount: number,
  mode: 'casual' | 'daily',
  archetypeId?: ArchetypeId
): Promise<GeneratedComment[]> {
  const baseSeed = Math.floor(Math.random() * 100000);
  const chunkCount = Math.max(16, Math.min(26, Math.ceil((targetCount + 16) / 2)));

  const [rawA, rawB] = await Promise.all([
    generateCandidateChunk(ai, chunkCount, mode, archetypeId, 0, baseSeed),
    generateCandidateChunk(ai, chunkCount, mode, archetypeId, 1, baseSeed + 23),
  ]);

  const preFiltered = filterAndNormalizeCommentBatch([...rawA, ...rawB], {
    requiredArchetypeId: archetypeId,
  });

  if (preFiltered.length === 0) return [];
  const verified = await auditCommentBatch(ai, preFiltered, archetypeId);
  const stamp = Date.now();
  return verified.map((item, idx) =>
    toGeneratedComment(
      item,
      `c_${stamp}_${idx}_${Math.random().toString(36).slice(2, 7)}`
    )
  );
}

function enqueuePoolWarm(mode: 'casual' | 'daily', archetypeId?: ArchetypeId): void {
  const poolKey = getPoolKey(mode, archetypeId);
  if (warmingPools.has(poolKey)) return;
  const existing = commentPools[poolKey] ?? [];
  if (!needsPoolReplenishment(existing.length, getPoolTargetSize(poolKey))) return;

  warmingPools.add(poolKey);
  warmQueue.push({ mode, archetypeId });
  void processWarmQueue();
}

async function processWarmQueue(): Promise<void> {
  if (isProcessingWarmQueue) return;
  isProcessingWarmQueue = true;

  try {
    while (warmQueue.length > 0) {
      const task = warmQueue.shift()!;
      const poolKey = getPoolKey(task.mode, task.archetypeId);
      try {
        const ai = getGenAiClient();
        const existing = commentPools[poolKey] ?? [];
        const targetSize = getPoolTargetSize(poolKey);
        const deficit = Math.max(20, targetSize - existing.length);
        const fresh = await generateVerifiedBatchSinglePass(
          ai,
          Math.min(deficit, 32),
          task.mode,
          task.archetypeId
        );
        if (fresh.length > 0) {
          commentPools[poolKey] = mergeIntoPool(
            commentPools[poolKey] ?? [],
            fresh,
            getMaxPoolSize(poolKey)
          );
          schedulePoolDiskSave();
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('GEMINI_API_KEY')) {
          warmQueue.length = 0;
          break;
        }
        console.error(`Background pool warm failed for ${poolKey}:`, msg);
      } finally {
        warmingPools.delete(poolKey);
      }
    }
  } finally {
    isProcessingWarmQueue = false;
  }
}

async function ensureFeedbackStore(): Promise<StoredFeedback[]> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(FEEDBACK_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function saveFeedbackStore(items: StoredFeedback[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(FEEDBACK_FILE, JSON.stringify(items, null, 2), 'utf8');
}

async function ensureFeedbackQuotaStore(): Promise<FeedbackQuotaStore> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(FEEDBACK_QUOTA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as FeedbackQuotaStore)
      : {};
  } catch {
    return {};
  }
}

async function saveFeedbackQuotaStore(store: FeedbackQuotaStore): Promise<void> {
  // Prune entries older than 3 UTC days so the quota file remains compact
  const validDates = new Set<string>();
  const now = Date.now();
  for (let i = 0; i < 3; i++) {
    validDates.add(getUtcDateKey(now - i * 86400000));
  }
  const pruned: FeedbackQuotaStore = {};
  for (const [dk, map] of Object.entries(store)) {
    if (validDates.has(dk) && map && typeof map === 'object') {
      pruned[dk] = map;
    }
  }
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(FEEDBACK_QUOTA_FILE, JSON.stringify(pruned, null, 2), 'utf8');
}

// In-process mutex to serialize feedback quota checks/writes and prevent race bypasses
let feedbackWriteLock: Promise<void> = Promise.resolve();
async function withFeedbackLock<T>(fn: () => Promise<T>): Promise<T> {
  const prev = feedbackWriteLock;
  let release!: () => void;
  feedbackWriteLock = new Promise<void>((resolve) => {
    release = resolve;
  });
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

const adSessions = new Map<string, FeedbackAdSessionRecord>();
const lastAdSessionByAccount = new Map<string, { at: number; dismissed: boolean }>();

function pruneAdSessions(nowMs: number = Date.now()): void {
  for (const [nonce, rec] of adSessions.entries()) {
    if (rec.expiresAt < nowMs || (rec.used && nowMs - rec.issuedAt > AD_SESSION_TTL_MS)) {
      adSessions.delete(nonce);
    }
  }
  for (const [acct, entry] of lastAdSessionByAccount.entries()) {
    if (nowMs - entry.at > 60_000) {
      lastAdSessionByAccount.delete(acct);
    }
  }
}

function computeFeedbackPayloadHash(authorName: string, message: string): string {
  return crypto
    .createHmac('sha256', AD_REWARD_HMAC_SECRET)
    .update(`${authorName}\0${message}`)
    .digest('hex');
}

function signAdTokenPayload(payload: {
  n: string;
  d: string;
  m: 'adsense' | 'preview';
  exp: number;
}): string {
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigHex = crypto
    .createHmac('sha256', AD_REWARD_HMAC_SECRET)
    .update(payloadB64)
    .digest('hex');
  return `${payloadB64}.${sigHex}`;
}

function verifyAndParseAdToken(
  token: string
): { n: string; d: string; m: 'adsense' | 'preview'; exp: number } | null {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, providedSigHex] = parts;
  if (!payloadB64 || !/^[a-f0-9]{64}$/.test(providedSigHex)) return null;

  const expectedSigHex = crypto
    .createHmac('sha256', AD_REWARD_HMAC_SECRET)
    .update(payloadB64)
    .digest('hex');

  const providedBuf = Buffer.from(providedSigHex, 'hex');
  const expectedBuf = Buffer.from(expectedSigHex, 'hex');
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (
      !parsed ||
      typeof parsed.n !== 'string' ||
      typeof parsed.d !== 'string' ||
      (parsed.m !== 'adsense' && parsed.m !== 'preview') ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

let cachedFirebaseProjectId: string | null = null;
async function getFirebaseProjectId(): Promise<string> {
  if (cachedFirebaseProjectId) return cachedFirebaseProjectId;
  try {
    const raw = await fs.readFile(FIREBASE_CONFIG_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (typeof parsed?.projectId === 'string' && parsed.projectId.trim()) {
      const projectId: string = parsed.projectId.trim();
      cachedFirebaseProjectId = projectId;
      return projectId;
    }
  } catch {
    // Ignore missing config in offline tests
  }
  return '';
}

let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } | null = null;
async function getGoogleSecureTokenCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedGoogleCerts && now < cachedGoogleCerts.expiresAt) {
    return cachedGoogleCerts.certs;
  }
  const resp = await fetch(GOOGLE_SECURETOKEN_CERTS_URL);
  if (!resp.ok) {
    throw new AuthTokenError('Unable to verify sign-in credentials right now.');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const maxAgeSec = maxAgeMatch ? Math.max(300, Math.min(86400, Number(maxAgeMatch[1]))) : 3600;
  cachedGoogleCerts = { certs, expiresAt: now + maxAgeSec * 1000 };
  return certs;
}

async function verifyFirebaseIdToken(token: string): Promise<string> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new AuthTokenError('Invalid authentication token format.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  let header: { alg?: string; kid?: string };
  let payload: { iss?: string; aud?: string; sub?: string; exp?: number; iat?: number };
  try {
    header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    throw new AuthTokenError('Malformed authentication token.');
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new AuthTokenError('Unsupported authentication token algorithm.');
  }

  const certs = await getGoogleSecureTokenCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new AuthTokenError('Unknown authentication signing key.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const sigBuf = Buffer.from(sigB64, 'base64url');
  if (!verifier.verify(certPem, sigBuf)) {
    throw new AuthTokenError('Invalid authentication token signature.');
  }

  const projectId = await getFirebaseProjectId();
  if (!projectId) {
    throw new AuthTokenError('Server authentication project is not configured.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new AuthTokenError('Invalid authentication token issuer.');
  }
  if (payload.aud !== projectId) {
    throw new AuthTokenError('Invalid authentication token audience.');
  }
  if (
    typeof payload.sub !== 'string' ||
    payload.sub.length < 1 ||
    payload.sub.length > 128 ||
    !/^[a-zA-Z0-9_\-]+$/.test(payload.sub)
  ) {
    throw new AuthTokenError('Invalid authentication token subject.');
  }
  if (typeof payload.exp !== 'number' || nowSec >= payload.exp) {
    throw new AuthTokenError('Authentication token expired. Please refresh and try again.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 60) {
    throw new AuthTokenError('Invalid authentication token issue time.');
  }

  return payload.sub;
}

function isSecureCookieRequest(req: express.Request): boolean {
  const xfProto = req.get('x-forwarded-proto');
  if (typeof xfProto === 'string' && xfProto.toLowerCase().includes('https')) return true;
  if (req.secure) return true;
  const host = (req.hostname || '').toLowerCase();
  return host === 'localhost' || host === '127.0.0.1';
}

function passesCsrfCheck(req: express.Request): boolean {
  // Accept explicit custom header from our SPA client
  const xrw = req.get('x-requested-with');
  if (typeof xrw === 'string' && xrw.toLowerCase() === 'mutedclient') {
    return true;
  }
  const origin = req.get('origin');
  const host = req.get('x-forwarded-host') || req.get('host');
  if (origin && host) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      return originHost === host.split(',')[0].trim().toLowerCase();
    } catch {
      return false;
    }
  }
  // Reject state-changing cookie requests lacking both matching Origin and custom header
  return false;
}

const cachedAnonSessions = new Map<string, { session: AnonymousAuthSession; expiresAtMs: number }>();

function hashTokenCacheKey(refreshToken: string): string {
  return crypto.createHash('sha256').update(refreshToken).digest('hex').slice(0, 32);
}

async function resolveOrCreateAnonymousSession(
  req: express.Request,
  res: express.Response,
  options: { createIfMissing: boolean }
): Promise<{ session: AnonymousAuthSession; isNew: boolean } | null> {
  if (!isServerFirebaseConfigured()) return null;

  const cookies = parseCookieHeader(req.headers.cookie);
  const sealed = cookies[SESSION_COOKIE_NAME];
  const secure = isSecureCookieRequest(req);

  if (sealed) {
    const refreshToken = unsealRefreshToken(sealed);
    if (refreshToken) {
      const cacheKey = hashTokenCacheKey(refreshToken);
      const cached = cachedAnonSessions.get(cacheKey);
      if (cached && cached.expiresAtMs > Date.now() + 60_000) {
        return { session: cached.session, isNew: false };
      }
      try {
        const refreshed = await refreshAnonymousTokenRest(refreshToken);
        cachedAnonSessions.set(cacheKey, {
          session: refreshed,
          expiresAtMs: Date.now() + refreshed.expiresInSec * 1000,
        });
        if (refreshed.refreshToken !== refreshToken) {
          const nextSealed = sealRefreshToken(refreshed.refreshToken);
          res.append('Set-Cookie', buildSessionCookieHeader(nextSealed, { secure }));
        }
        return { session: refreshed, isNew: false };
      } catch (err) {
        cachedAnonSessions.delete(cacheKey);
        if (err instanceof FirebaseRestError && err.status >= 500) {
          throw err;
        }
        // Invalid/revoked refresh token — clear and fall through to create a fresh device identity
        res.append('Set-Cookie', buildClearSessionCookieHeader({ secure }));
      }
    }
  }

  if (!options.createIfMissing) return null;

  const created = await signInAnonymouslyRest();
  const nextSealed = sealRefreshToken(created.refreshToken);
  res.append('Set-Cookie', buildSessionCookieHeader(nextSealed, { secure }));
  cachedAnonSessions.set(hashTokenCacheKey(created.refreshToken), {
    session: created,
    expiresAtMs: Date.now() + created.expiresInSec * 1000,
  });
  return { session: created, isNew: true };
}

async function ensureRemoteProfile(
  session: AnonymousAuthSession,
  seedProfile?: PlayerProfile
): Promise<{ profile: PlayerProfile; created: boolean }> {
  const existing = await getFirestoreProfileRest(session);
  if (existing) {
    return { profile: existing, created: false };
  }
  const initial = await createFirestoreProfileRest(
    session,
    normalizePlayerProfile(seedProfile)
  );
  return { profile: initial, created: true };
}

async function resolveFeedbackIdentity(
  req: express.Request,
  res: express.Response,
  dateKey: string,
  options: { createAnonIfMissing?: boolean } = {}
): Promise<RequestIdentity> {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.trim().length > 0) {
    const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (!match) {
      throw new AuthTokenError('Invalid Authorization header.');
    }
    const uid = await verifyFirebaseIdToken(match[1].trim());
    return { accountKey: `uid:${uid}`, accountType: 'google', uid };
  }

  if (isServerFirebaseConfigured()) {
    try {
      const resolved = await resolveOrCreateAnonymousSession(req, res, {
        createIfMissing: Boolean(options.createAnonIfMissing),
      });
      if (resolved) {
        return {
          accountKey: `uid:${resolved.session.uid}`,
          accountType: 'anonymous',
          uid: resolved.session.uid,
          anonSession: resolved.session,
        };
      }
    } catch (err) {
      if (err instanceof FirebaseRestError && err.status === 401) {
        throw new AuthTokenError(err.message);
      }
      // Fall through to deterministic guest key only if Firebase Auth is momentarily unreachable
      console.warn(
        'Anonymous Firebase auth temporarily unavailable for feedback identity:',
        err instanceof Error ? err.message : err
      );
    }
  }

  const ip = (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
  const ua = (typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '').slice(
    0,
    180
  );
  const guestHasher = ADSENSE_API_SECRET
    ? crypto.createHmac('sha256', ADSENSE_API_SECRET)
    : crypto.createHash('sha256');
  const guestDigest = guestHasher
    .update(`muted-guest-quota:v1:${dateKey}:${ip}:${ua}`)
    .digest('hex')
    .slice(0, 32);
  return { accountKey: `guest:${guestDigest}`, accountType: 'guest' };
}

function getQuotaCount(store: FeedbackQuotaStore, dateKey: string, accountKey: string): number {
  const dayMap = store[dateKey];
  if (!dayMap) return 0;
  const count = Number(dayMap[accountKey] ?? 0);
  return Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
}

function getPublicAdSenseConfig() {
  return {
    enabled: ADSENSE_ENABLED,
    clientId: ADSENSE_ENABLED ? ADSENSE_CLIENT_ID : null,
    adChannel: ADSENSE_ENABLED && ADSENSE_AD_CHANNEL ? ADSENSE_AD_CHANNEL : null,
    testMode: ADSENSE_TEST_MODE,
    previewDurationMs: AD_PREVIEW_DURATION_MS,
  };
}

async function createServer() {
  commentPools = await loadCommentPoolFromDisk();

  // Warm casual + today's daily archetype first, then remaining daily pools in background (non-blocking)
  const todayArchetypeId = getServerDailyArchetypeId();
  const allArchetypes = Object.keys(ARCHETYPE_DETAILS) as ArchetypeId[];
  setTimeout(() => {
    enqueuePoolWarm('casual');
    enqueuePoolWarm('daily', todayArchetypeId);
    for (const archId of allArchetypes) {
      if (archId !== todayArchetypeId) {
        enqueuePoolWarm('daily', archId);
      }
    }
  }, 150);

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/comments/batch', async (req, res) => {
    try {
      const body = req.body ?? {};
      const mode: 'casual' | 'daily' = body.mode === 'daily' ? 'daily' : 'casual';
      const archetypeId =
        typeof body.archetypeId === 'string' && body.archetypeId in ARCHETYPE_DETAILS
          ? (body.archetypeId as ArchetypeId)
          : undefined;
      const requestedCount = Math.min(
        Math.max(Number(body.count) || INITIAL_BATCH_SIZE, MIN_READY_BATCH_SIZE),
        100
      );
      const excludeIds = Array.isArray(body.excludeIds)
        ? body.excludeIds.filter((x: unknown): x is string => typeof x === 'string')
        : [];
      const excludeTexts = Array.isArray(body.excludeTexts)
        ? body.excludeTexts.filter((x: unknown): x is string => typeof x === 'string')
        : [];

      if (mode === 'daily' && !archetypeId) {
        res.status(400).json({ error: 'Valid archetypeId is required for daily mode.' });
        return;
      }

      const poolKey = getPoolKey(mode, archetypeId);
      const pool = commentPools[poolKey] ?? [];

      // INSTANT PATH: serve directly from verified memory/disk pool in < 10ms
      if (pool.length >= MIN_READY_BATCH_SIZE) {
        const recent = recentlyServedByPool.get(poolKey) ?? [];
        const { selected, unseenRemaining } = selectBatchFromPool(pool, requestedCount, {
          excludeIds: [...excludeIds, ...recent],
          excludeTexts,
        });
        recordServedIds(poolKey, selected);

        // Keep pool fresh in background without delaying the response
        if (unseenRemaining < requestedCount || needsPoolReplenishment(pool.length, getPoolTargetSize(poolKey))) {
          enqueuePoolWarm(mode, archetypeId);
        }

        res.json({
          items: selected,
          mode,
          archetypeId: archetypeId ?? null,
        });
        return;
      }

      // COLD-START FALLBACK: pool is genuinely empty, generate a fast verified batch & save to pool
      const ai = getGenAiClient();
      const freshItems = await generateVerifiedBatchSinglePass(
        ai,
        Math.min(requestedCount, 24),
        mode,
        archetypeId
      );

      if (freshItems.length > 0) {
        commentPools[poolKey] = mergeIntoPool(
          commentPools[poolKey] ?? [],
          freshItems,
          getMaxPoolSize(poolKey)
        );
        schedulePoolDiskSave();
        recordServedIds(poolKey, freshItems);
      }

      // Immediately schedule background top-up so subsequent calls are instant
      enqueuePoolWarm(mode, archetypeId);

      res.json({
        items: freshItems.slice(0, requestedCount),
        mode,
        archetypeId: archetypeId ?? null,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate comments.';
      console.error('Error in /api/comments/batch:', message);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/comments/explain', async (req, res) => {
    try {
      const rawItems = Array.isArray(req.body?.mistakes) ? req.body.mistakes : [];
      const sanitized: ExplainInputItem[] = rawItems
        .filter(
          (m: unknown): m is ExplainInputItem =>
            Boolean(
              m &&
                typeof (m as ExplainInputItem).id === 'string' &&
                typeof (m as ExplainInputItem).comment === 'string' &&
                VALID_CATEGORIES.has((m as ExplainInputItem).chosenCategory) &&
                VALID_CATEGORIES.has((m as ExplainInputItem).correctCategory)
            )
        )
        .slice(0, 40);

      if (sanitized.length === 0) {
        res.json({ items: [] });
        return;
      }

      const ai = getGenAiClient();
      const explained = await generateExplanations(ai, sanitized);
      res.json({ items: explained });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate explanations.';
      console.error('Error in /api/comments/explain:', message);
      res.status(500).json({ error: message });
    }
  });

  // --- Player Identity, Progression, Collectibles & Customization (Server-side Firebase REST proxy) ---

  app.get('/api/player/session', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isServerFirebaseConfigured()) {
      res.json({
        configured: false,
        mode: 'local',
        uid: null,
        isAnonymous: false,
        isNewPlayer: false,
        profile: null,
        unlocks: [],
      });
      return;
    }

    try {
      const resolved = await resolveOrCreateAnonymousSession(req, res, { createIfMissing: true });
      if (!resolved) {
        res.json({
          configured: false,
          mode: 'local',
          uid: null,
          isAnonymous: false,
          isNewPlayer: false,
          profile: null,
          unlocks: [],
        });
        return;
      }

      const { session, isNew } = resolved;
      const { profile, created } = await ensureRemoteProfile(session);
      const unlocks = await listFirestoreUnlocksRest(session).catch(() => []);

      res.json({
        configured: true,
        mode: 'firebase',
        uid: session.uid,
        isAnonymous: true,
        isNewPlayer: isNew || created,
        profile,
        unlocks,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to establish player session.';
      console.error('Error in /api/player/session:', msg);
      res.status(err instanceof FirebaseRestError ? err.status : 502).json({
        configured: true,
        mode: 'local',
        error: 'Cloud save is temporarily unavailable. Continuing with local progress.',
      });
    }
  });

  app.post('/api/player/match-complete', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!passesCsrfCheck(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    if (!isServerFirebaseConfigured()) {
      res.status(503).json({ configured: false, error: 'Cloud storage is not configured yet.' });
      return;
    }

    try {
      const resolved = await resolveOrCreateAnonymousSession(req, res, { createIfMissing: true });
      if (!resolved) {
        res.status(503).json({ configured: false, error: 'Cloud storage is not configured yet.' });
        return;
      }
      const { session } = resolved;
      const body = req.body ?? {};
      const mode: GameMode = body.mode === 'daily' ? 'daily' : 'casual';
      const archetypeId =
        typeof body.archetypeId === 'string' && body.archetypeId in ARCHETYPE_DETAILS
          ? (body.archetypeId as ArchetypeId)
          : null;
      if (mode === 'daily' && !archetypeId) {
        res.status(400).json({ error: 'Valid archetypeId is required for Daily Challenge matches.' });
        return;
      }

      const rawPoints = Number(body.totalPoints);
      if (!Number.isFinite(rawPoints) || rawPoints < 0 || rawPoints > 500) {
        res.status(400).json({ error: 'Invalid match points value.' });
        return;
      }
      const classifiedCount = Math.max(0, Math.min(500, Math.floor(Number(body.classifiedCount) || 0)));
      const correctCount = Math.max(0, Math.min(classifiedCount, Math.floor(Number(body.correctCount) || 0)));
      const todayKey =
        typeof body.todayKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.todayKey)
          ? body.todayKey
          : getTodayDateKey();

      const { profile: currentProfile } = await ensureRemoteProfile(session);
      const { updatedProfile, countedForDaily } = applyRoundResult(currentProfile, {
        mode,
        archetypeId,
        roundPointsAwarded: rawPoints,
        todayKey,
      });

      const cfg = getServerFirebaseConfig();
      const matchId = `m_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      const newlyUnlocked = diffNewlyUnlockedCollectibles(currentProfile, updatedProfile);
      const extraWrites: Array<Record<string, unknown>> = [
        buildMatchWriteOp(cfg, session.uid, {
          matchId,
          mode,
          archetypeId,
          totalPoints: rawPoints,
          classifiedCount,
          correctCount,
          countedForDaily,
        }),
      ];

      for (const item of newlyUnlocked) {
        extraWrites.push(buildUnlockWriteOp(cfg, session.uid, item));
      }

      const savedProfile = await updateFirestoreProfileRest(session, updatedProfile, extraWrites);
      res.json({
        ok: true,
        matchId,
        countedForDaily,
        profile: savedProfile,
        newlyUnlocked,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save match progression.';
      console.error('Error in /api/player/match-complete:', msg);
      res.status(err instanceof FirebaseRestError ? err.status : 502).json({ error: msg });
    }
  });

  app.post('/api/player/unlocks', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!passesCsrfCheck(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    if (!isServerFirebaseConfigured()) {
      res.status(503).json({ configured: false, error: 'Cloud storage is not configured yet.' });
      return;
    }

    try {
      const resolved = await resolveOrCreateAnonymousSession(req, res, { createIfMissing: false });
      if (!resolved) {
        res.status(401).json({ error: 'Active player session required.' });
        return;
      }
      const { session } = resolved;
      const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId.trim() : '';
      if (!isSafeFirestoreId(itemId)) {
        res.status(400).json({ error: 'Invalid collectible item ID.' });
        return;
      }

      const { profile } = await ensureRemoteProfile(session);
      const earned = computeUnlockedCollectibles(profile);
      const matched: CollectibleUnlockRecord | undefined = earned.find((i) => i.itemId === itemId);
      if (!matched) {
        res.status(403).json({ error: 'This collectible has not been unlocked yet.' });
        return;
      }

      await saveCollectibleUnlockRest(session, matched);
      res.json({ ok: true, unlocked: matched });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to persist collectible unlock.';
      console.error('Error in /api/player/unlocks:', msg);
      res.status(err instanceof FirebaseRestError ? err.status : 502).json({ error: msg });
    }
  });

  app.patch('/api/player/profile', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!passesCsrfCheck(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    if (!isServerFirebaseConfigured()) {
      res.status(503).json({ configured: false, error: 'Cloud storage is not configured yet.' });
      return;
    }

    try {
      const resolved = await resolveOrCreateAnonymousSession(req, res, { createIfMissing: true });
      if (!resolved) {
        res.status(503).json({ configured: false, error: 'Cloud storage is not configured yet.' });
        return;
      }
      const { session } = resolved;
      const body = req.body ?? {};
      const { profile: currentProfile } = await ensureRemoteProfile(session);

      const result = sanitizeCustomizationPatch(currentProfile, {
        username: body.username,
        selectedAvatarId: body.selectedAvatarId,
        selectedMarginId: body.selectedMarginId,
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }

      const savedProfile = await updateFirestoreProfileRest(session, result.nextProfile);
      res.json({ ok: true, profile: savedProfile });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save profile customization.';
      console.error('Error in /api/player/profile:', msg);
      res.status(err instanceof FirebaseRestError ? err.status : 502).json({ error: msg });
    }
  });

  app.get('/api/feedback', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      let idToken: string | undefined;
      if (isServerFirebaseConfigured()) {
        try {
          const resolved = await resolveOrCreateAnonymousSession(req, res, {
            createIfMissing: false,
          });
          idToken = resolved?.session.idToken;
        } catch {
          // Public query still works without token
        }
        try {
          const fsItems = await listPublicFeedbackRest(idToken);
          res.json({ items: fsItems, source: 'firebase' });
          return;
        } catch (err) {
          console.warn(
            'Falling back to local feedback store:',
            err instanceof Error ? err.message : err
          );
        }
      }
      const items = await ensureFeedbackStore();
      const sorted = [...items].sort((a, b) => b.createdAt - a.createdAt);
      res.json({ items: sorted, source: 'local' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load feedback.';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/feedback/config', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const dateKey = getUtcDateKey();
      const identity = await resolveFeedbackIdentity(req, res, dateKey, {
        createAnonIfMissing: false,
      });
      let usedToday = 0;
      if (identity.anonSession) {
        try {
          usedToday = await getFirestoreFeedbackQuotaRest(identity.anonSession, dateKey);
        } catch {
          const quotaStore = await ensureFeedbackQuotaStore();
          usedToday = getQuotaCount(quotaStore, dateKey, identity.accountKey);
        }
      } else {
        const quotaStore = await ensureFeedbackQuotaStore();
        usedToday = getQuotaCount(quotaStore, dateKey, identity.accountKey);
      }

      res.json({
        dailyLimit: DAILY_FEEDBACK_LIMIT,
        usedToday,
        remainingToday: getRemainingFeedbackQuota(usedToday, DAILY_FEEDBACK_LIMIT),
        dateKey,
        accountType: identity.accountType,
        adsense: getPublicAdSenseConfig(),
      });
    } catch (err) {
      if (err instanceof AuthTokenError) {
        res.status(401).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Unable to load feedback settings.' });
    }
  });

  app.post('/api/feedback/ad-session', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!passesCsrfCheck(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    try {
      const now = Date.now();
      pruneAdSessions(now);
      const dateKey = getUtcDateKey(now);
      const identity = await resolveFeedbackIdentity(req, res, dateKey, {
        createAnonIfMissing: true,
      });

      const rawName = typeof req.body?.authorName === 'string' ? req.body.authorName.trim() : '';
      if (!rawName || rawName.length > MAX_AUTHOR_NAME_CHARS) {
        res.status(400).json({ error: 'Please set a profile username (1–32 characters) first.' });
        return;
      }
      const draftValidation = validateFeedbackDraft(req.body?.message);
      if (!draftValidation.valid) {
        res.status(400).json({ error: draftValidation.error || 'Invalid feedback message.' });
        return;
      }

      let usedToday = 0;
      if (identity.anonSession) {
        try {
          usedToday = await getFirestoreFeedbackQuotaRest(identity.anonSession, dateKey);
        } catch {
          const quotaStore = await ensureFeedbackQuotaStore();
          usedToday = getQuotaCount(quotaStore, dateKey, identity.accountKey);
        }
      } else {
        const quotaStore = await ensureFeedbackQuotaStore();
        usedToday = getQuotaCount(quotaStore, dateKey, identity.accountKey);
      }

      if (!canSubmitFeedbackToday(usedToday, DAILY_FEEDBACK_LIMIT)) {
        res.status(429).json({
          error: `Daily limit reached. You can submit up to ${DAILY_FEEDBACK_LIMIT} feedback reviews per day.`,
          dailyLimit: DAILY_FEEDBACK_LIMIT,
          usedToday,
          remainingToday: 0,
          dateKey,
        });
        return;
      }

      const lastAttempt = lastAdSessionByAccount.get(identity.accountKey);
      if (lastAttempt) {
        const requiredWait = lastAttempt.dismissed
          ? AD_DISMISSED_COOLDOWN_MS
          : AD_SESSION_COOLDOWN_MS;
        const elapsed = now - lastAttempt.at;
        if (elapsed < requiredWait) {
          const retrySec = Math.ceil((requiredWait - elapsed) / 1000);
          res.status(429).json({
            error: `Please wait ${retrySec}s before starting another ad.`,
            retryAfterSec: retrySec,
          });
          return;
        }
      }

      const mode: 'adsense' | 'preview' = ADSENSE_ENABLED ? 'adsense' : 'preview';
      const minViewMs = mode === 'adsense' ? AD_LIVE_MIN_VERIFY_MS : AD_PREVIEW_MIN_VERIFY_MS;
      const nonce = crypto.randomBytes(24).toString('base64url');
      const expiresAt = now + AD_SESSION_TTL_MS;

      const record: FeedbackAdSessionRecord = {
        nonce,
        accountKey: identity.accountKey,
        dateKey,
        messageHash: computeFeedbackPayloadHash(rawName, draftValidation.trimmed),
        mode,
        issuedAt: now,
        expiresAt,
        minViewMs,
        used: false,
      };
      adSessions.set(nonce, record);
      lastAdSessionByAccount.set(identity.accountKey, { at: now, dismissed: false });

      const adToken = signAdTokenPayload({
        n: nonce,
        d: dateKey,
        m: mode,
        exp: expiresAt,
      });

      res.status(201).json({
        adToken,
        issuedAt: now,
        expiresAt,
        minViewMs,
        mode,
        dailyLimit: DAILY_FEEDBACK_LIMIT,
        usedToday,
        remainingToday: getRemainingFeedbackQuota(usedToday, DAILY_FEEDBACK_LIMIT),
        dateKey,
      });
    } catch (err) {
      if (err instanceof AuthTokenError) {
        res.status(401).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Unable to prepare ad session.' });
    }
  });

  app.post('/api/feedback/ad-dismissed', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!passesCsrfCheck(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    try {
      const now = Date.now();
      const dateKey = getUtcDateKey(now);
      const identity = await resolveFeedbackIdentity(req, res, dateKey, {
        createAnonIfMissing: false,
      });
      const token = typeof req.body?.adToken === 'string' ? req.body.adToken : '';
      const parsed = verifyAndParseAdToken(token);
      if (parsed) {
        const session = adSessions.get(parsed.n);
        if (session && session.accountKey === identity.accountKey) {
          session.used = true;
          adSessions.delete(parsed.n);
        }
      }
      lastAdSessionByAccount.set(identity.accountKey, { at: now, dismissed: true });
      res.json({ ok: true });
    } catch {
      res.json({ ok: true });
    }
  });

  app.post('/api/feedback', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!passesCsrfCheck(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    try {
      const now = Date.now();
      pruneAdSessions(now);
      const dateKey = getUtcDateKey(now);
      const identity = await resolveFeedbackIdentity(req, res, dateKey, {
        createAnonIfMissing: true,
      });

      const rawName = typeof req.body?.authorName === 'string' ? req.body.authorName.trim() : '';
      if (!rawName || rawName.length > MAX_AUTHOR_NAME_CHARS) {
        res.status(400).json({ error: 'Please set a profile username (1–32 characters) first.' });
        return;
      }
      const draftValidation = validateFeedbackDraft(req.body?.message);
      if (!draftValidation.valid) {
        res.status(400).json({ error: draftValidation.error || 'Invalid feedback message.' });
        return;
      }

      const adCompletionStatus =
        typeof req.body?.adCompletionStatus === 'string' ? req.body.adCompletionStatus : '';
      if (adCompletionStatus !== 'viewed') {
        res.status(403).json({
          error: 'Please watch the ad in full before your feedback can be posted.',
        });
        return;
      }

      const adToken = typeof req.body?.adToken === 'string' ? req.body.adToken : '';
      const parsedToken = verifyAndParseAdToken(adToken);
      if (!parsedToken) {
        res.status(403).json({
          error: 'A valid ad verification session is required to post feedback.',
        });
        return;
      }

      const result = await withFeedbackLock(async () => {
        const session = adSessions.get(parsedToken.n);
        if (!session || session.used || now > session.expiresAt) {
          return {
            status: 403 as const,
            body: { error: 'Ad verification expired or was already used. Please try again.' },
          };
        }
        if (session.accountKey !== identity.accountKey) {
          return {
            status: 403 as const,
            body: { error: 'Ad verification does not match your current account.' },
          };
        }
        if (session.dateKey !== dateKey) {
          return {
            status: 403 as const,
            body: { error: 'Your ad verification crossed midnight UTC. Please submit again.' },
          };
        }
        const expectedHash = computeFeedbackPayloadHash(rawName, draftValidation.trimmed);
        if (session.messageHash !== expectedHash) {
          return {
            status: 403 as const,
            body: { error: 'Feedback text changed after the ad started. Please watch the ad again.' },
          };
        }
        if (now - session.issuedAt < session.minViewMs) {
          return {
            status: 403 as const,
            body: { error: 'The ad must be watched in full before your feedback can be posted.' },
          };
        }

        const feedbackId = `fb_${now}_${Math.random().toString(36).slice(2, 8)}`;

        if (identity.anonSession) {
          // Consume token after checking Firestore quota atomically on commit
          let usedToday = 0;
          try {
            const committed = await commitFirestoreFeedbackWithQuotaRest(identity.anonSession, {
              feedbackId,
              authorName: rawName,
              message: draftValidation.trimmed,
              dateKey,
              dailyLimit: DAILY_FEEDBACK_LIMIT,
            });
            session.used = true;
            adSessions.delete(parsedToken.n);
            usedToday = committed.usedToday;
            const entry: StoredFeedback = {
              id: feedbackId,
              authorName: rawName,
              message: draftValidation.trimmed,
              createdAt: committed.createdAtMs,
              dateKey,
            };
            return {
              status: 201 as const,
              body: {
                item: entry,
                quota: {
                  dailyLimit: DAILY_FEEDBACK_LIMIT,
                  usedToday,
                  remainingToday: getRemainingFeedbackQuota(usedToday, DAILY_FEEDBACK_LIMIT),
                  dateKey,
                },
              },
            };
          } catch (fsErr) {
            if (fsErr instanceof FirebaseRestError && fsErr.status === 429) {
              return {
                status: 429 as const,
                body: {
                  error: fsErr.message,
                  dailyLimit: DAILY_FEEDBACK_LIMIT,
                  usedToday: DAILY_FEEDBACK_LIMIT,
                  remainingToday: 0,
                  dateKey,
                },
              };
            }
            if (fsErr instanceof FirebaseRestError && fsErr.status === 409) {
              return {
                status: 409 as const,
                body: { error: fsErr.message },
              };
            }
            console.warn(
              'Firestore feedback commit failed, falling back to local store:',
              fsErr instanceof Error ? fsErr.message : fsErr
            );
          }
        }

        const quotaStore = await ensureFeedbackQuotaStore();
        const usedToday = getQuotaCount(quotaStore, dateKey, identity.accountKey);
        if (!canSubmitFeedbackToday(usedToday, DAILY_FEEDBACK_LIMIT)) {
          return {
            status: 429 as const,
            body: {
              error: `Daily limit reached. You can submit up to ${DAILY_FEEDBACK_LIMIT} feedback reviews per day.`,
              dailyLimit: DAILY_FEEDBACK_LIMIT,
              usedToday,
              remainingToday: 0,
              dateKey,
            },
          };
        }

        // Consume single-use token before persisting
        session.used = true;
        adSessions.delete(parsedToken.n);

        const nextUsed = usedToday + 1;
        quotaStore[dateKey] = quotaStore[dateKey] || {};
        quotaStore[dateKey][identity.accountKey] = nextUsed;
        await saveFeedbackQuotaStore(quotaStore);

        const items = await ensureFeedbackStore();
        const entry: StoredFeedback = {
          id: feedbackId,
          authorName: rawName,
          message: draftValidation.trimmed,
          createdAt: now,
          dateKey,
        };
        const updated = [entry, ...items].slice(0, 250);
        await saveFeedbackStore(updated);

        return {
          status: 201 as const,
          body: {
            item: entry,
            quota: {
              dailyLimit: DAILY_FEEDBACK_LIMIT,
              usedToday: nextUsed,
              remainingToday: getRemainingFeedbackQuota(nextUsed, DAILY_FEEDBACK_LIMIT),
              dateKey,
            },
          },
        };
      });

      res.status(result.status).json(result.body);
    } catch (err) {
      if (err instanceof AuthTokenError) {
        res.status(401).json({ error: err.message });
        return;
      }
      const message = err instanceof Error ? err.message : 'Failed to save feedback.';
      res.status(500).json({ error: message });
    }
  });

  // Cache static WebP artwork and frame assets aggressively so repeat page opens are instant
  app.use('/assets/aistudio', (_req, res, next) => {
    res.setHeader('Cache-Control', 'public, max-age=2592000, stale-while-revalidate=86400');
    next();
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir, { maxAge: '30d' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Muted server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
