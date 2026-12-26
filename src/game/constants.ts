import type {
  ArchetypeDefinition,
  ArchetypeId,
  CategoryDefinition,
  CommentArchetypeKey,
  IdealResponseKey,
  MarginDefinition,
  NegativityType,
  PlayerProfile,
  ResponseCategory,
  TierName,
} from './types.ts';

export const GAME_DURATION_SECONDS = 75;
export const INTRO_COUNTDOWN_SECONDS = 3;
export const CASUAL_INTRO_COUNTDOWN_SECONDS = 5;
export const DAILY_INTRO_COUNTDOWN_SECONDS = 5;
export const SCOREBOARD_HOLD_SECONDS = 5;
export const INITIAL_BATCH_SIZE = 40;
export const MIN_READY_BATCH_SIZE = 10;
export const REFILL_TRIGGER_CLASSIFIED = 35;
export const REFILL_BATCH_SIZE = 40;
export const REFILL_LEAD_COMMENTS = INITIAL_BATCH_SIZE - REFILL_TRIGGER_CLASSIFIED;
export const CORNER_EFFECT_MS = 2000;
export const MIN_COMMENT_WORDS = 8;
export const MAX_COMMENT_WORDS = 10;
export const MAX_COMMENT_CHARS = 92;

export const NEGATIVITY_TYPES: readonly NegativityType[] = [
  'dismissal',
  'mockery',
  'provocation',
  'personal_attack',
  'condescension',
  'misinformation',
  'manipulation',
  'harassment',
] as const;

export const COMMENT_ARCHETYPE_KEYS: readonly CommentArchetypeKey[] = [
  'dismissive_one',
  'provocateur',
  'know_it_all',
  'goalpost_mover',
  'personal_attacker',
  'mocking_one',
] as const;

export const IDEAL_RESPONSE_KEYS: readonly IdealResponseKey[] = [
  'deflect',
  'counter',
  'humor',
  'disengage',
] as const;

export const RESPONSE_STRATEGY_RUBRICS: Record<
  IdealResponseKey,
  { category: ResponseCategory; appropriateWhen: string; notIdealWhen: string }
> = {
  deflect: {
    category: 'Deflect',
    appropriateWhen:
      'Pure taste, hobby, or preference snobbery/gatekeeping about a thing (NOT the person), with no joke, no insult, and no false factual claim.',
    notIdealWhen:
      'Contains any false factual claim, playful absurd joke/mockery, personal insult, harassment, or deliberate rage-bait.',
  },
  counter: {
    category: 'Counter',
    appropriateWhen:
      'A single, clearly false and checkable real-world/common-knowledge claim stated smugly or confidently (health, science, tech, history, money), with no insults or jokes.',
    notIdealWhen:
      'Opinion, taste judgment, mockery, sarcasm, personal insult, harassment, or pure bait with no checkable false fact.',
  },
  humor: {
    category: 'Humor',
    appropriateWhen:
      'Lighthearted, absurd, hyperbolic, or petty playful teasing/roasting that is clearly safe to laugh off without emotional harm.',
    notIdealWhen:
      'Cruel humiliation, direct personal insults, harassment, serious hostility, false factual claims, or dry taste-gatekeeping with no comedic exaggeration.',
  },
  disengage: {
    category: 'Disengage',
    appropriateWhen:
      'Direct personal attacks/insults on worth or intelligence, cruel humiliation, harassment, blatant rage-bait, or bad-faith goalpost shifting.',
    notIdealWhen:
      'Pure checkable misinformation without personal insults, harmless dry taste snobbery, or goofy/playful hyperbolic teasing.',
  },
};

export const SCOREBOARD_SERENITY_HEADING = 'Embrace your inner peace.';
export const SCOREBOARD_SERENITY_MESSAGE =
  "Let go of any negativity or harsh words you may have encountered on social media. Most online hostility comes from shallow places—protect your calm, breathe easy, and remember it's really not that deep.";

export const GENERAL_PLAY_CORRECT_EMOJIS = ['👍', '❤️', '😄', '😂', '😎', '🥰'] as const;
export const GENERAL_PLAY_WRONG_EMOJIS = ['💔', '😓', '😮‍💨', '🥺', '😭', '😩'] as const;

export const WRONG_CATEGORY_WEIGHTS: Record<ResponseCategory, number> = {
  Disengage: 0.2,
  Humor: 0.1,
  Counter: 0.1,
  Deflect: 0.1,
};

export const CATEGORIES: CategoryDefinition[] = [
  {
    id: 'Deflect',
    title: 'Deflect',
    description: "Redirect the conversation without accepting the troll's framing.",
    example: '"You don\'t have to enjoy it. Other people are allowed to."',
    usefulFor: 'Unnecessary dismissiveness and attempts to provoke defensiveness.',
    wrongWeight: 0.1,
    shortcut: '1',
  },
  {
    id: 'Counter',
    title: 'Counter',
    description: 'Correct misinformation or challenge an argument with relevant facts.',
    example: '"That\'s not quite accurate. Here\'s what the evidence actually says."',
    usefulFor: 'Consequential misinformation where a brief correction genuinely helps.',
    wrongWeight: 0.1,
    shortcut: '2',
  },
  {
    id: 'Humor',
    title: 'Humor',
    description: 'Use lightheartedness to disarm an unnecessary provocation.',
    example: '"I\'ll make sure to consult the official music police next time."',
    usefulFor: 'Harmless mockery and moments where humor removes the emotional sting.',
    wrongWeight: 0.1,
    shortcut: '3',
  },
  {
    id: 'Disengage',
    title: 'Disengage',
    description:
      'Give the interaction no further attention. Walk away, mute, block or report where appropriate.',
    example: 'No reply. No explanation. No further investment.',
    usefulFor: 'Personal attacks, harassment, baiting, and unproductive arguments.',
    wrongWeight: 0.2,
    shortcut: '4',
  },
];

export const TIERS: { name: TierName; requiredPoints: number }[] = [
  { name: 'Novice', requiredPoints: 50 },
  { name: 'Competent', requiredPoints: 100 },
  { name: 'Proficient', requiredPoints: 150 },
  { name: 'Expert', requiredPoints: 200 },
];

export const ARCHETYPES: ArchetypeDefinition[] = [
  {
    id: 'dismissive',
    name: 'The Dismissive One',
    description: 'Makes others feel foolish for their interests, opinions or preferences.',
    lesson: 'Not every opinion deserves a defense.',
    counterPersona: {
      id: 'unapologetic',
      name: 'THE UNAPOLOGETIC',
      description:
        "Doesn't seek validation for personal interests, preferences or opinions. Understands that differences in taste don't require justification or approval.",
      mastery: 'Self-assurance',
      example: '"I don\'t need your approval to enjoy what I enjoy."',
      primaryHex: '#C16BFF',
      secondaryHex: '#8056FF',
      imageSrc: '/assets/aistudio/Gemini_Generated_Image_0203c99cdd3278d4_36ed00a9.webp',
    },
  },
  {
    id: 'provocateur',
    name: 'The Provocateur',
    description: 'Deliberately baits people into emotional reactions.',
    lesson: 'Recognize the bait before reacting.',
    counterPersona: {
      id: 'baitbreaker',
      name: 'THE BAITBREAKER',
      description:
        "Recognizes deliberate provocation and refuses to be controlled by someone else's attempts to trigger a reaction. Knows when silence is the most effective response.",
      mastery: 'Emotional composure',
      example: '"Not every invitation deserves a response."',
      primaryHex: '#F04FAF',
      secondaryHex: '#AD5CFF',
      imageSrc: '/assets/aistudio/Gemini_Generated_Image_51c7c2e62f08ad33_004f5d09.webp',
    },
  },
  {
    id: 'know_it_all',
    name: 'The Know-It-All',
    description: 'Uses false authority, selective facts or intellectual superiority.',
    lesson: "Correct misinformation when worthwhile, but don't confuse confidence with credibility.",
    counterPersona: {
      id: 'truthkeeper',
      name: 'THE TRUTHKEEPER',
      description:
        'Separates evidence from confidence, recognizes misleading claims and knows when a factual correction is worthwhile. Values understanding over winning an argument.',
      mastery: 'Critical thinking',
      example: '"Confidence is not evidence. Understanding is."',
      primaryHex: '#19D5E8',
      secondaryHex: '#438DFF',
      imageSrc: '/assets/aistudio/Gemini_Generated_Image_e4e1edd5d8c51fdf_7eab525e.webp',
    },
  },
  {
    id: 'goalpost_mover',
    name: 'The Goalpost Mover',
    description: 'Changes arguments whenever their original position is challenged.',
    lesson: 'Recognize when a discussion has stopped being productive.',
    counterPersona: {
      id: 'anchor',
      name: 'THE ANCHOR',
      description:
        'Recognizes shifting arguments and impossible standards. Understands when a discussion has lost its purpose and refuses to chase an endlessly changing finish line.',
      mastery: 'Discernment',
      example: '"I know when the goal has stopped being the point."',
      primaryHex: '#39DBA7',
      secondaryHex: '#8AF3CE',
      imageSrc: '/assets/aistudio/Gemini_Generated_Image_113cc8c978120545_eca5be5c.webp',
    },
  },
  {
    id: 'personal_attacker',
    name: 'The Personal Attacker',
    description: 'Abandons the argument and targets the individual.',
    lesson: "Protect your boundaries. You don't have to defend your worth.",
    counterPersona: {
      id: 'boundarykeeper',
      name: 'THE BOUNDARYSETTER',
      description:
        'Recognizes when disagreement becomes personal hostility and protects their boundaries without feeling compelled to defend their identity, character or worth.',
      mastery: 'Self-respect',
      example: '"Your words do not define my worth."',
      primaryHex: '#F2BD62',
      secondaryHex: '#E8D29B',
      imageSrc: '/assets/aistudio/Gemini_Generated_Image_fcb47404da876284_58b613da.webp',
    },
  },
  {
    id: 'mocking',
    name: 'The Mocking One',
    description: 'Uses ridicule and sarcasm to belittle people or things they appreciate.',
    lesson: "Someone else's ridicule doesn't diminish what you enjoy.",
    counterPersona: {
      id: 'unfazed',
      name: 'THE UNFAZED',
      description:
        "Doesn't allow ridicule or sarcasm to dictate what they enjoy, express or participate in. Can recognize humour without becoming the unwilling subject of someone else's humiliation.",
      mastery: 'Self-confidence',
      example: '"You can laugh at me. I can still enjoy myself."',
      primaryHex: '#56B4FF',
      secondaryHex: '#9C7BFF',
      imageSrc: '/assets/aistudio/Gemini_Generated_Image_5cb38a8ffc6e6e9e_09d47f02.webp',
    },
  },
];

export const CASUAL_MARGINS: MarginDefinition[] = [
  {
    id: 'margin_prism',
    name: 'Novice Margin Frame',
    tier: 'Novice',
    requiredPoints: 50,
    description: '',
    primaryHex: '#19D5E8',
    secondaryHex: '#438DFF',
    cornerStyle: 'prism',
    borderImageSrc: '/assets/aistudio/Gemini_Generated_Image_0266fa58afb2b107_4c8affda.webp',
    borderInset: {
      top: '11.5%',
      right: '11.5%',
      bottom: '9.5%',
      left: '11.5%',
      radius: '7%',
    },
  },
  {
    id: 'margin_vapor',
    name: 'Competent Margin Frame',
    tier: 'Competent',
    requiredPoints: 100,
    description: '',
    primaryHex: '#8056FF',
    secondaryHex: '#C16BFF',
    cornerStyle: 'vapor',
    borderImageSrc: '/assets/aistudio/Gemini_Generated_Image_99644e6935ce60e5_20d571d7.webp',
    borderInset: {
      top: '13%',
      right: '14.5%',
      bottom: '11.5%',
      left: '14.5%',
      radius: '6%',
    },
  },
  {
    id: 'margin_sanctuary',
    name: 'Proficient Margin Frame',
    tier: 'Proficient',
    requiredPoints: 150,
    description: '',
    primaryHex: '#39DBA7',
    secondaryHex: '#8AF3CE',
    cornerStyle: 'sanctuary',
    borderImageSrc: '/assets/aistudio/Gemini_Generated_Image_c78b7e36cff1e694_d311f3c1.webp',
    borderInset: {
      top: '9.2%',
      right: '10.5%',
      bottom: '8.8%',
      left: '10.5%',
      radius: '8%',
    },
  },
  {
    id: 'margin_sovereign',
    name: 'Expert Margin Frame',
    tier: 'Expert',
    requiredPoints: 200,
    description: '',
    primaryHex: '#F2BD62',
    secondaryHex: '#E8D29B',
    cornerStyle: 'sovereign',
    borderImageSrc: '/assets/aistudio/Gemini_Generated_Image_edb48f247fea5dda_4f4f7f3f.webp',
    borderInset: {
      top: '13%',
      right: '14.5%',
      bottom: '13.5%',
      left: '14.5%',
      radius: '6%',
    },
  },
];

export const DEFAULT_ARCHETYPE_POINTS: Record<ArchetypeId, number> = {
  dismissive: 0,
  provocateur: 0,
  know_it_all: 0,
  goalpost_mover: 0,
  personal_attacker: 0,
  mocking: 0,
};

export const FEATURED_SCOREBOARD_ARTWORK_SRC =
  '/assets/aistudio/Gemini_Generated_Image_23f175c6d6db6d28_4565c436.webp';
export const FEATURED_SCOREBOARD_BORDER_SRC =
  '/assets/aistudio/Gemini_Generated_Image_858705645fa4ceb1_caf8a4b4.webp';
export const FEATURED_SCOREBOARD_BORDER_INSET = {
  top: '10%',
  right: '10%',
  bottom: '7.5%',
  left: '10%',
  radius: '6%',
};

export const CASUAL_COUNTDOWN_ARTWORK_SRC =
  '/assets/aistudio/Gemini_Generated_Image_916d8da3a546eef4_2f507195.webp';
export const CASUAL_COUNTDOWN_BORDER_SRC =
  '/assets/aistudio/Gemini_Generated_Image_8ba640dd0c8fc762_dfdb4ba4.webp';
export const CASUAL_COUNTDOWN_BORDER_INSET = {
  top: '5%',
  right: '6%',
  bottom: '5%',
  left: '6%',
  radius: '6%',
};

export const DAILY_COUNTDOWN_BORDER_SRC =
  '/assets/aistudio/Gemini_Generated_Image_f9823a46c755411d_1bfd092b.webp';
export const DAILY_COUNTDOWN_BORDER_INSET = {
  top: '13%',
  right: '12%',
  bottom: '10%',
  left: '12%',
  radius: '8%',
};

export const DAILY_COUNTDOWN_ARTWORKS: Partial<
  Record<ArchetypeId, { imageSrc: string; alt: string }>
> = {
  dismissive: {
    imageSrc: '/assets/aistudio/Gemini_Generated_Image_500d6b45a57a8c5d_9db79cc0.webp',
    alt: 'Vampire lord framed by glowing crystal geodes',
  },
  mocking: {
    imageSrc: '/assets/aistudio/Gemini_Generated_Image_25b1db3de0d33aa2_5b9c1a89.webp',
    alt: 'Three mocking Victorian silhouettes at tea framed by glowing crystal geodes',
  },
  personal_attacker: {
    imageSrc: '/assets/aistudio/Gemini_Generated_Image_c3f7243db8b32d9d_6276c9b4.webp',
    alt: 'Hooded rogue on a moonlit rooftop framed by glowing crystal geodes',
  },
  goalpost_mover: {
    imageSrc: '/assets/aistudio/Gemini_Generated_Image_c3b7e3c86d5dcd78_114fb369.webp',
    alt: 'Sly nine-tailed desert fox amid ancient arches framed by glowing crystal geodes',
  },
  know_it_all: {
    imageSrc: '/assets/aistudio/Gemini_Generated_Image_dd935ba408659a6f_f896c1bd.webp',
    alt: 'Smug scholar cherry-picking from a glowing book framed by glowing crystal geodes',
  },
  provocateur: {
    imageSrc: '/assets/aistudio/Gemini_Generated_Image_ebaa9789f31270ef_9396d395.webp',
    alt: 'Grinning jester dangling a glowing bait hook framed by glowing crystal geodes',
  },
};

export function createDefaultProfile(): PlayerProfile {
  return {
    username: 'Unbothered Player',
    casualPoints: 0,
    dailyPoints: 0,
    archetypePoints: { ...DEFAULT_ARCHETYPE_POINTS },
    lastDailyPlayedDate: '',
    selectedAvatarId: '',
    selectedMarginId: '',
  };
}
