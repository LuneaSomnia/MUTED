export type ResponseCategory = 'Deflect' | 'Counter' | 'Humor' | 'Disengage';

export type NegativityType =
  | 'dismissal'
  | 'mockery'
  | 'provocation'
  | 'personal_attack'
  | 'condescension'
  | 'misinformation'
  | 'manipulation'
  | 'harassment';

export type CommentArchetypeKey =
  | 'dismissive_one'
  | 'provocateur'
  | 'know_it_all'
  | 'goalpost_mover'
  | 'personal_attacker'
  | 'mocking_one';

export type IdealResponseKey = 'deflect' | 'counter' | 'humor' | 'disengage';

export type ArchetypeId =
  | 'dismissive'
  | 'provocateur'
  | 'know_it_all'
  | 'goalpost_mover'
  | 'personal_attacker'
  | 'mocking';

export type TierName = 'Novice' | 'Competent' | 'Proficient' | 'Expert';

export type GameMode = 'casual' | 'daily';

export type AppScreen =
  | 'home'
  | 'intro'
  | 'playing'
  | 'scoreboard'
  | 'profile'
  | 'feedback';

export interface CategoryDefinition {
  id: ResponseCategory;
  title: ResponseCategory;
  description: string;
  example: string;
  usefulFor: string;
  wrongWeight: number;
  shortcut: string;
}

export interface ArchetypeDefinition {
  id: ArchetypeId;
  name: string;
  description: string;
  lesson: string;
  counterPersona: {
    id: string;
    name: string;
    description: string;
    mastery: string;
    example: string;
    primaryHex: string;
    secondaryHex: string;
    imageSrc?: string;
  };
}

export interface MarginDefinition {
  id: string;
  name: string;
  tier: TierName;
  requiredPoints: number;
  description: string;
  primaryHex: string;
  secondaryHex: string;
  cornerStyle: 'prism' | 'vapor' | 'sanctuary' | 'sovereign';
  borderImageSrc?: string;
  borderInset?: {
    top: string;
    right: string;
    bottom: string;
    left: string;
    radius?: string;
  };
}

export interface StructuredCommentData {
  comment: string;
  eligible: boolean;
  negativity_type: NegativityType[];
  target: string;
  primary_tactic: string;
  archetype: CommentArchetypeKey;
  archetype_rationale?: string;
  context: string;
  evidence: string;
  ideal_response: IdealResponseKey;
  explanation: string;
}

export interface GeneratedComment extends StructuredCommentData {
  id: string;
  category: ResponseCategory;
  why?: string;
  similarExample?: string;
}

export interface ClassifiedMistake {
  id: string;
  comment: string;
  chosenCategory: ResponseCategory;
  correctCategory: ResponseCategory;
  why: string;
  similarExample: string;
  pointsAwarded: number;
  negativity_type?: NegativityType[];
  target?: string;
  primary_tactic?: string;
  archetype?: CommentArchetypeKey;
  context?: string;
  evidence?: string;
}

export interface RoundSummary {
  mode: GameMode;
  archetypeId: ArchetypeId | null;
  totalPoints: number;
  classifiedCount: number;
  correctCount: number;
  mistakes: ClassifiedMistake[];
  countedForDaily: boolean;
}

export interface PlayerProfile {
  username: string;
  casualPoints: number;
  dailyPoints: number;
  archetypePoints: Record<ArchetypeId, number>;
  lastDailyPlayedDate: string;
  selectedAvatarId: string;
  selectedMarginId: string;
}

export interface FeedbackEntry {
  id: string;
  authorName: string;
  message: string;
  createdAt: number;
}
