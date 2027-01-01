import { tr, type Learning } from './lang';
export type RankId = 'E' | 'D' | 'C' | 'B' | 'A' | 'S';
export type Mode = 'en-fr' | 'fr-en' | 'mixed' | 'conjugation' | 'irregular' | 'dictation' | 'review' | 'boss'
  | 'truth' | 'listen' | 'pairs' | 'letters' | 'order' | 'tense' | 'proof' | 'mime' | 'arcade' | 'rush' | 'tower' | 'drill';

/** Une langue et ce qui y a été gagné. */
export interface Language {
  id: Learning; started: boolean; name: string; level: number; rank: RankId; totalXp: number; streak: number; lastPlayed: string | null;
}
export interface Goal { id: string; name: string; progress: number; target: number }
export interface Quest {
  name: string; goals: Goal[]; completed: boolean; secondsLeft: number;
  rewardXp: number; rewardGold: number; rewardStatPoints: number;
}
export interface Achievement {
  id: string; name: string; description: string; title: string; gold: number;
  progress: number; threshold: number; unlocked: boolean;
}
export interface Skill { id: string; tenseId: string | null; name: string; correct: number; total: number }
export interface Player {
  name: string; level: number; xp: number; xpNext: number; totalXp: number; rank: RankId; title: string; titles: string[];
  gold: number; statPoints: number; stats: Record<string, number>; inventory: Record<string, number>;
  doubleXpArmed: boolean; streak: number; bestStreak: number; maxHp: number; hints: number; notice: string | null; quest: Quest;
  correct: number; wrong: number; gatesCleared: number; bossesDefeated: number; bestCombo: number;
  chests: number; giftReady: boolean; shadows: number; totalVerbs: number; dueVerbs: number; dueWords: number;
  exam: { rank: RankId; bossName: string; requiredLevel: number; available: boolean; nextRank: RankId | null; passed: boolean };
  week: { date: string; xp: number }[]; skills: Skill[]; achievements: Achievement[];
}
export interface Gate {
  rank: RankId; label: string; gateName: string; unlocked: boolean; questions: number; seconds: number; xp: number; gold: number;
  verbCount: number; bossName: string; bossHp: number; bossLevel: number; bossAvailable: boolean; bossDefeated: boolean;
  tenses: { id: string; name: string; localName: string }[];
}
export interface StartRequest { mode: Mode; rank: RankId; tenseId: string | null; audio?: boolean }
export interface Question {
  index: number; type: Mode; input: 'choice' | 'text' | 'forms' | 'order' | 'letters' | 'pairs'; prompt: string; instruction: string;
  tenseName: string | null; tenseLocalName: string | null; form: VerbForm | null;
  subject: string | null; formula: string | null; choices: string[]; seconds: number; mastery: number;
  /** Phrase à lire à voix haute (dictée). */
  speech: string | null;
  /** Verbes à relier (paires). */
  left: string[];
  /** XP triplée. */
  golden: boolean;
  /** Mime : l'action à jouer. */
  scene: string | null;
}
export interface QuizState {
  sessionId: string; mode: Mode; rank: RankId; gateName: string; hp: number; maxHp: number; total: number;
  bossHp: number; bossMaxHp: number; bossName: string | null; hints: number; potions: number; doubleXp: boolean;
  tenseId: string | null; answered: number; combo: number; question: Question;
  /** Course ou tour : pas de nombre de questions fixé, on joue pour le score. */
  endless: boolean; secondsLeft: number; best: number; score: number;
  /** Entraînement d'un temps : sa jauge. */
  drill: Drill | null;
}
export type VerbForm = 'affirmative' | 'negative' | 'interrogative';
/** Phrases d'un temps écrites correctement au moins une fois ; missed : ratées, à refaire. */
export interface Drill { done: number; total: number; missed: number; forms: { form: VerbForm; done: number; total: number }[] }
export interface GameEvent {
  type: 'shadow' | 'level-up' | 'rank-up' | 'achievement' | 'quest' | 'contract' | 'drill'; title: string; detail: string; rank: RankId | null; value: number;
}
export interface QuizResult {
  success: boolean; answered: number; correctCount: number; xpTotal: number; xpBonus: number; gold: number;
  lootName: string | null; bestCombo: number; mistakes: { prompt: string; given: string; expected: string }[];
  chests: ChestId[]; record: boolean;
}
export interface AnswerResult {
  correct: boolean; note: string | null; expected: string[]; verb: string; meaning: string; example: string;
  tenseExample: { before: string; verb: string; after: string; tense: string; tenseFr: string } | null;
  explanation: { mistake: string | null; rules: string[] } | null;
  xpGained: number; combo: number; critical: boolean; damage: number; hp: number; bossHp: number; mastery: number;
  events: GameEvent[]; next: Question | null; result: QuizResult | null; drill: Drill | null;
}
export type ChestId = 'common' | 'rare' | 'epic';
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export interface Gifts {
  calendar: { day: number; label: string; icon: string; chest: ChestId | null; claimed: boolean; today: boolean }[]; giftReady: boolean;
  chests: ChestInfo[]; contracts: Contract[]; activeDays: number;
  week: { days: number; chest: ChestId; ready: boolean; claimed: boolean }[]; cards: number; totalCards: number; dueCards: number;
}
export interface ChestInfo { id: ChestId; name: string; rank: RankId; owned: number; price: number; contents: string; odds: Record<Rarity, number> }
export interface Contract { id: string; name: string; progress: number; target: number; done: boolean; chest: ChestId; mode: Mode }
export interface Reward { label: string; chest: ChestId | null }
export interface Card { id: string; rarity: Rarity; text: string | null; meaning: string | null; example: string | null; mastery: number; due: boolean }
export interface OpenedChest { name: string; rank: RankId; gold: number; items: string[]; card: Card; isNew: boolean; refund: number; events: GameEvent[] }
export interface CardChallenge { cardId: string; rarity: Rarity; text: string; choices: string[]; left: number }
export interface CardAnswer { correct: boolean; card: Card; xp: number; left: number; events: GameEvent[] }

export const CHESTS: Record<ChestId, { name: string; rank: RankId }> = {
  common: { name: tr("Coffre d'ombre", 'Shadow chest'), rank: 'E' }, rare: { name: tr('Coffre de mana', 'Mana chest'), rank: 'B' }, epic: { name: tr('Coffre du Monarque', "Monarch's chest"), rank: 'S' },
};
export const RARITIES: { id: Rarity; name: string }[] = [
  { id: 'legendary', name: tr('Légendaires', 'Legendary') }, { id: 'epic', name: tr('Épiques', 'Epic') }, { id: 'rare', name: tr('Rares', 'Rare') }, { id: 'common', name: tr('Communes', 'Common') },
];
export interface Hint { text: string; removedChoices: string[]; hintsLeft: number }
export interface ShopItem { id: string; name: string; description: string; price: number; icon: string; owned: number }
export interface Verb {
  id: string; rank: RankId; base: string; past: string; participle: string; gerund: string; irregular: boolean; meanings: string[];
  example: string; mastery: number; correct: number; wrong: number; extracted: boolean; soldier: string;
}
export interface VerbTable {
  id: string; base: string; stative: boolean;
  tenses: { name: string; localName: string; lines: string[]; negative: string; question: string }[];
}
export interface Tense {
  id: string; rank: RankId; name: string; localName: string; formula: string; usage: string; example: string; exampleMeaning: string; tip: string; drill: Drill;
}

export type UnitKind = 'strategy' | 'grammar' | 'vocabulary' | 'listening' | 'reading' | 'exam';
export interface UnitSummary { id: string; kind: UnitKind; title: string; intro: string; questions: number; best: number | null; done: boolean }
export interface Course { rank: RankId; title: string; cefr: string; target: number; intro: string; done: number; units: UnitSummary[] }
export interface Courses {
  courses: Course[]; mistakes: number; suggested: RankId; placed: boolean; dueWords: number; knownWords: number; totalWords: number;
  simulations: { date: string; listening: number; reading: number }[];
}
export interface Lesson extends UnitSummary {
  rank: RankId; points: { title: string; text: string; examples: { text: string; meaning: string }[] }[]; trap: string | null;
  words: { text: string; meaning: string; example: string }[]; nextId: string | null;
}
export interface AudioLine { voice: 'W' | 'W2' | 'M'; text: string }
export interface TrainingQuestion { index: number; prompt: string; choices: string[] }
export interface TrainingGroup { part: number; audio: AudioLine[]; passage: string | null; questions: TrainingQuestion[] }
export interface Training {
  sessionId: string; unitId: string; kind: UnitKind | 'review'; rank: RankId; title: string; seconds: number; total: number; groups: TrainingGroup[];
  /** Réponses déjà données, quand on reprend un entraînement interrompu. */
  answers: { index: number; choice: number; feedback: TrainingFeedback }[];
}
/** Tout est null pendant un test blanc. */
export interface TrainingFeedback { correct: boolean | null; right: number | null; why: string | null }
export interface TrainingResult {
  unitId: string; kind: UnitKind | 'review'; correct: number; total: number; percent: number; passed: boolean; firstPass: boolean; xp: number; gold: number;
  parts: { part: number; correct: number; total: number }[];
  corrections: { part: number; prompt: string; given: string | null; expected: string; why: string }[]; events: GameEvent[];
  /** Rang conseillé, après le test de niveau. */
  suggested: RankId | null;
}

export const UNIT_KINDS: Record<UnitKind, { label: string; icon: string }> = {
  strategy: { label: tr('Méthode', 'Strategy'), icon: 'info' }, grammar: { label: tr('Grammaire', 'Grammar'), icon: 'book' }, vocabulary: { label: tr('Vocabulaire', 'Vocabulary'), icon: 'scroll' },
  listening: { label: tr('Écoute', 'Listening'), icon: 'sound' }, reading: { label: tr('Lecture', 'Reading'), icon: 'search' }, exam: { label: tr('Test blanc', 'Mock test'), icon: 'swords' },
};
/** 0 : exercices de vocabulaire, hors format de l'examen. */
export const PARTS: Record<number, string> = {
  0: tr('Vocabulaire', 'Vocabulary'), 2: tr('questions-réponses', 'Questions and replies'), 3: tr('conversation', 'Conversation'), 4: tr('annonce ou message', 'Announcement or message'), 5: tr('phrases à compléter', 'Sentences to complete'), 6: tr('texte à compléter', 'Text to complete'), 7: tr('lecture', 'Reading'),
};

export const FORMS: Record<VerbForm, string> = { affirmative: tr('Affirmation', 'Affirmative'), negative: tr('Négation', 'Negative'), interrogative: 'Question' };
export const RANKS: RankId[] = ['E', 'D', 'C', 'B', 'A', 'S'];
