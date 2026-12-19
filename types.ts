export interface President {
  id: number;
  name: string;
  party: string;
  termStart: number;
  termEnd: number | null; // Can be null for the current president
  context: string;
  title: string;
  imageUrl?: string;
  sealUrl?: string;
}

export type GameState = 'start' | 'playing' | 'feedback' | 'end' | 'review' | 'privacy' | 'terms' | 'leaderboard';

export type GameMode = 'year' | 'president' | 'fact';

export interface LeaderboardEntry {
  name: string;
  score: number;
  totalTimeLeft: number;
  date: string;
}

export interface HighScores {
  year: LeaderboardEntry[];
  president: LeaderboardEntry[];
  fact: LeaderboardEntry[];
}

export interface LastYearGuess {
  type: 'year';
  isCorrect: boolean;
  guessedYear: number;
  correctYear: number;
  timedOut?: boolean;
}

export interface LastPresidentGuess {
  type: 'president';
  isCorrect: boolean;
  guessedPresidentId: number;
  correctPresidentId: number;
  timedOut?: boolean;
}

export interface LastFactGuess {
  type: 'fact';
  isCorrect: boolean;
  guessedPresidentId: number;
  correctPresidentId: number;
  timedOut?: boolean;
}

export type AnyLastGuess = LastYearGuess | LastPresidentGuess | LastFactGuess;

export type CareerCategory = 
  | 'education'
  | 'military'
  | 'early_career'
  | 'state_local'
  | 'federal_diplomatic'
  | 'presidency'
  | 'post_presidency';

export interface CareerNode {
  id: string;
  category: CareerCategory;
  role: string;
  organization?: string;
  location?: string;
  years: string;
  details: string;
  highlight?: boolean;
}

export interface PresidentCareerProfile {
  presidentId: number;
  presidentName: string;
  highestEducation: string;
  almaMater: string;
  primaryField: string;
  steppingStoneRole: string;
  treeNodes: CareerNode[];
}

export type EraId = 'all' | 'early-republic' | 'civil-war' | 'american-century' | 'modern-america';

export interface EraConfig {
  id: EraId;
  periodName: string | null;
  labelKey: string;
  shortLabelKey: string;
  yearRangeLabel: string;
  startYear: number; // Inclusive president termStart lower bound
  endYear: number;   // Exclusive president termStart upper bound
  timelineStart: number;
  timelineEnd: number;
  timelineTickStep: number;
  roundDurationSeconds: number;
  yearTolerance: number;
  accentColor: string;
  barColor: string;
}

export interface RoundRecord {
  roundNumber: number;
  president: President;
  targetPresident: President;
  guess: AnyLastGuess;
  timeRemaining: number;
}

export interface PersonalBest {
  score: number;
  totalRounds: number;
  totalTimeLeft: number;
  eraId: EraId;
  date: string;
}

export interface EraMasteryRecord {
  gamesPlayed: number;
  totalCorrect: number;
  totalQuestions: number;
  bestScore: number;
  bestTotalRounds: number;
  bestAccuracy: number;
  bestTimeLeft: number;
  masteredPresidentIds: number[];
  lastPlayed?: string;
}

export interface PlayerProgress {
  version: number;
  totalGamesPlayed: number;
  totalCorrect: number;
  totalQuestions: number;
  currentAnswerStreak: number;
  bestAnswerStreak: number;
  personalBestsByMode: Partial<Record<GameMode, PersonalBest>>;
  personalBestsByModeAndEra: Partial<Record<string, PersonalBest>>;
  eraMastery: Record<EraId, EraMasteryRecord>;
}

export interface GameOutcomeSummary {
  isNewModeBest: boolean;
  isNewEraBest: boolean;
  bestStreakInGame: number;
  isNewAllTimeStreak: boolean;
}

