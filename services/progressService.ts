import {
  EraId,
  EraMasteryRecord,
  GameMode,
  GameOutcomeSummary,
  PersonalBest,
  PlayerProgress,
  RoundRecord,
} from '../types';
import { ERA_CONFIGS, getPresidentEraId } from '../constants';

const STORAGE_KEY = 'us_presidents_progress_v1';
const PROGRESS_VERSION = 1;

const createEmptyEraMastery = (): EraMasteryRecord => ({
  gamesPlayed: 0,
  totalCorrect: 0,
  totalQuestions: 0,
  bestScore: 0,
  bestTotalRounds: 0,
  bestAccuracy: 0,
  bestTimeLeft: 0,
  masteredPresidentIds: [],
});

export const createEmptyProgress = (): PlayerProgress => ({
  version: PROGRESS_VERSION,
  totalGamesPlayed: 0,
  totalCorrect: 0,
  totalQuestions: 0,
  currentAnswerStreak: 0,
  bestAnswerStreak: 0,
  personalBestsByMode: {},
  personalBestsByModeAndEra: {},
  eraMastery: {
    all: createEmptyEraMastery(),
    'early-republic': createEmptyEraMastery(),
    'civil-war': createEmptyEraMastery(),
    'american-century': createEmptyEraMastery(),
    'modern-america': createEmptyEraMastery(),
  },
});

const sanitizeEraRecord = (raw: unknown): EraMasteryRecord => {
  const empty = createEmptyEraMastery();
  if (!raw || typeof raw !== 'object') return empty;
  const r = raw as Record<string, unknown>;
  const ids = Array.isArray(r.masteredPresidentIds)
    ? Array.from(new Set(r.masteredPresidentIds.filter((id): id is number => typeof id === 'number')))
    : [];
  return {
    gamesPlayed: typeof r.gamesPlayed === 'number' && r.gamesPlayed >= 0 ? r.gamesPlayed : 0,
    totalCorrect: typeof r.totalCorrect === 'number' && r.totalCorrect >= 0 ? r.totalCorrect : 0,
    totalQuestions: typeof r.totalQuestions === 'number' && r.totalQuestions >= 0 ? r.totalQuestions : 0,
    bestScore: typeof r.bestScore === 'number' && r.bestScore >= 0 ? r.bestScore : 0,
    bestTotalRounds: typeof r.bestTotalRounds === 'number' && r.bestTotalRounds >= 0 ? r.bestTotalRounds : 0,
    bestAccuracy: typeof r.bestAccuracy === 'number' && r.bestAccuracy >= 0 ? r.bestAccuracy : 0,
    bestTimeLeft: typeof r.bestTimeLeft === 'number' && r.bestTimeLeft >= 0 ? r.bestTimeLeft : 0,
    masteredPresidentIds: ids,
    lastPlayed: typeof r.lastPlayed === 'string' ? r.lastPlayed : undefined,
  };
};

export const loadProgress = (): PlayerProgress => {
  const fallback = createEmptyProgress();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    if (!parsed || typeof parsed !== 'object') return fallback;

    const eraMastery = { ...fallback.eraMastery };
    if (parsed.eraMastery && typeof parsed.eraMastery === 'object') {
      for (const era of ERA_CONFIGS) {
        eraMastery[era.id] = sanitizeEraRecord(parsed.eraMastery[era.id]);
      }
    }

    return {
      version: PROGRESS_VERSION,
      totalGamesPlayed: typeof parsed.totalGamesPlayed === 'number' ? parsed.totalGamesPlayed : 0,
      totalCorrect: typeof parsed.totalCorrect === 'number' ? parsed.totalCorrect : 0,
      totalQuestions: typeof parsed.totalQuestions === 'number' ? parsed.totalQuestions : 0,
      currentAnswerStreak: typeof parsed.currentAnswerStreak === 'number' ? parsed.currentAnswerStreak : 0,
      bestAnswerStreak: typeof parsed.bestAnswerStreak === 'number' ? parsed.bestAnswerStreak : 0,
      personalBestsByMode:
        parsed.personalBestsByMode && typeof parsed.personalBestsByMode === 'object'
          ? parsed.personalBestsByMode
          : {},
      personalBestsByModeAndEra:
        parsed.personalBestsByModeAndEra && typeof parsed.personalBestsByModeAndEra === 'object'
          ? parsed.personalBestsByModeAndEra
          : {},
      eraMastery,
    };
  } catch {
    return fallback;
  }
};

export const saveProgress = (progress: PlayerProgress): void => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota or private-mode errors
  }
};

export const resetProgress = (): PlayerProgress => {
  const empty = createEmptyProgress();
  saveProgress(empty);
  return empty;
};

const isBetterBest = (candidate: PersonalBest, existing?: PersonalBest): boolean => {
  if (!existing) return true;
  if (candidate.score !== existing.score) return candidate.score > existing.score;
  return candidate.totalTimeLeft > existing.totalTimeLeft;
};

export const getModeEraKey = (mode: GameMode, eraId: EraId): string => `${mode}:${eraId}`;

export const recordCompletedGame = (params: {
  gameMode: GameMode;
  eraId: EraId;
  rounds: RoundRecord[];
  score: number;
  totalTimeLeft: number;
}): { progress: PlayerProgress; summary: GameOutcomeSummary } => {
  const { gameMode, eraId, rounds, score, totalTimeLeft } = params;
  const totalRounds = rounds.length;
  const prev = loadProgress();
  const nowIso = new Date().toISOString();

  // Compute streaks across the completed game (continuing from prior currentAnswerStreak)
  let runningStreak = prev.currentAnswerStreak;
  let bestStreakAllTime = prev.bestAnswerStreak;
  let bestStreakInGame = 0;
  let currentGameStreak = 0;

  for (const r of rounds) {
    if (r.guess.isCorrect) {
      runningStreak += 1;
      currentGameStreak += 1;
      if (currentGameStreak > bestStreakInGame) bestStreakInGame = currentGameStreak;
      if (runningStreak > bestStreakAllTime) bestStreakAllTime = runningStreak;
    } else {
      runningStreak = 0;
      currentGameStreak = 0;
    }
  }

  const isNewAllTimeStreak = bestStreakAllTime > prev.bestAnswerStreak;

  // Update personal bests
  const candidateBest: PersonalBest = {
    score,
    totalRounds,
    totalTimeLeft,
    eraId,
    date: nowIso,
  };

  const prevModeBest = prev.personalBestsByMode[gameMode];
  const isNewModeBest = score > 0 && isBetterBest(candidateBest, prevModeBest);
  const nextPersonalBestsByMode: Partial<Record<GameMode, PersonalBest>> = {
    ...prev.personalBestsByMode,
    ...(isNewModeBest || !prevModeBest ? { [gameMode]: candidateBest } : {}),
  };

  const modeEraKey = getModeEraKey(gameMode, eraId);
  const prevEraBest = prev.personalBestsByModeAndEra[modeEraKey];
  const isNewEraBest = score > 0 && isBetterBest(candidateBest, prevEraBest);
  const nextPersonalBestsByModeAndEra: Partial<Record<string, PersonalBest>> = {
    ...prev.personalBestsByModeAndEra,
    ...(isNewEraBest || !prevEraBest ? { [modeEraKey]: candidateBest } : {}),
  };

  // Clone eraMastery records
  const nextEraMastery: Record<EraId, EraMasteryRecord> = {
    all: { ...prev.eraMastery.all, masteredPresidentIds: [...prev.eraMastery.all.masteredPresidentIds] },
    'early-republic': {
      ...prev.eraMastery['early-republic'],
      masteredPresidentIds: [...prev.eraMastery['early-republic'].masteredPresidentIds],
    },
    'civil-war': {
      ...prev.eraMastery['civil-war'],
      masteredPresidentIds: [...prev.eraMastery['civil-war'].masteredPresidentIds],
    },
    'american-century': {
      ...prev.eraMastery['american-century'],
      masteredPresidentIds: [...prev.eraMastery['american-century'].masteredPresidentIds],
    },
    'modern-america': {
      ...prev.eraMastery['modern-america'],
      masteredPresidentIds: [...prev.eraMastery['modern-america'].masteredPresidentIds],
    },
  };

  // Update played era's game-level stats
  const playedRecord = nextEraMastery[eraId];
  const accuracy = totalRounds > 0 ? Math.round((score / totalRounds) * 100) : 0;
  playedRecord.gamesPlayed += 1;
  playedRecord.totalCorrect += score;
  playedRecord.totalQuestions += totalRounds;
  playedRecord.lastPlayed = nowIso;
  if (
    score > playedRecord.bestScore ||
    (score === playedRecord.bestScore && totalTimeLeft > playedRecord.bestTimeLeft)
  ) {
    playedRecord.bestScore = score;
    playedRecord.bestTotalRounds = totalRounds;
    playedRecord.bestTimeLeft = totalTimeLeft;
  }
  if (accuracy > playedRecord.bestAccuracy) {
    playedRecord.bestAccuracy = accuracy;
  }

  // Also credit per-president mastery across both 'all' and each president's native era
  for (const r of rounds) {
    if (!r.guess.isCorrect) continue;
    const p = r.targetPresident;
    const nativeEra = getPresidentEraId(p.termStart);
    if (!nextEraMastery.all.masteredPresidentIds.includes(p.id)) {
      nextEraMastery.all.masteredPresidentIds.push(p.id);
    }
    if (!nextEraMastery[nativeEra].masteredPresidentIds.includes(p.id)) {
      nextEraMastery[nativeEra].masteredPresidentIds.push(p.id);
    }
    // When playing 'all', also contribute round-level accuracy to each president's native era
    if (eraId === 'all') {
      nextEraMastery[nativeEra].totalCorrect += 1;
    }
  }
  if (eraId === 'all') {
    for (const r of rounds) {
      const nativeEra = getPresidentEraId(r.targetPresident.termStart);
      nextEraMastery[nativeEra].totalQuestions += 1;
    }
  }

  const nextProgress: PlayerProgress = {
    version: PROGRESS_VERSION,
    totalGamesPlayed: prev.totalGamesPlayed + 1,
    totalCorrect: prev.totalCorrect + score,
    totalQuestions: prev.totalQuestions + totalRounds,
    currentAnswerStreak: runningStreak,
    bestAnswerStreak: bestStreakAllTime,
    personalBestsByMode: nextPersonalBestsByMode,
    personalBestsByModeAndEra: nextPersonalBestsByModeAndEra,
    eraMastery: nextEraMastery,
  };

  saveProgress(nextProgress);

  return {
    progress: nextProgress,
    summary: {
      isNewModeBest,
      isNewEraBest,
      bestStreakInGame,
      isNewAllTimeStreak,
    },
  };
};
