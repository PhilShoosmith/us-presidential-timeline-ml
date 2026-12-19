import React, { useState, useEffect, useMemo } from 'react';
import { EraId, GameMode, GameOutcomeSummary, President, RoundRecord } from '../types';
import { getEraConfig } from '../constants';
import { db } from '../lib/firebase';
import { collection, query, where, orderBy, limit, getDocs } from 'firebase/firestore';
import { useLanguage } from '../contexts/LanguageContext';
import { BookOpen, GitBranch, CheckCircle2, XCircle, Clock, Trophy, Flame, RotateCcw } from 'lucide-react';

interface EndScreenProps {
  score: number;
  totalRounds: number;
  totalTimeLeft: number;
  gameMode: GameMode;
  selectedEra: EraId;
  rounds: RoundRecord[];
  allPresidents: President[];
  outcomeSummary: GameOutcomeSummary | null;
  onPlayAgain: () => void;
  onRestart: () => void;
  onSaveScore: (name: string) => Promise<void> | void;
  onLearnMore: (president: President) => void;
  onShowCareer: (president: President) => void;
}

const MODE_LABEL_KEYS: Record<GameMode, string> = {
  fact: 'start.guessPresident',
  year: 'start.guessYear',
  president: 'start.guessSuccessor',
};

const EndScreen: React.FC<EndScreenProps> = ({
  score,
  totalRounds,
  totalTimeLeft,
  gameMode,
  selectedEra,
  rounds,
  allPresidents,
  outcomeSummary,
  onPlayAgain,
  onRestart,
  onSaveScore,
  onLearnMore,
  onShowCareer,
}) => {
  const { t } = useLanguage();
  const [displayScore, setDisplayScore] = useState(0);
  const [playerName, setPlayerName] = useState('');
  const [isHighScore, setIsHighScore] = useState(false);
  const [checkingScore, setCheckingScore] = useState(selectedEra === 'all');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'missed'>('all');

  const eraConfig = useMemo(() => getEraConfig(selectedEra), [selectedEra]);

  const missedRounds = useMemo(
    () => rounds.filter(r => !r.guess.isCorrect),
    [rounds]
  );

  const visibleRounds = reviewFilter === 'missed' ? missedRounds : rounds;

  useEffect(() => {
    if (selectedEra !== 'all') {
      setIsHighScore(false);
      setCheckingScore(false);
      return;
    }

    let cancelled = false;
    setCheckingScore(true);

    const checkHighScore = async () => {
      try {
        if (!db) {
          if (!cancelled) setIsHighScore(true);
          return;
        }
        const q = query(
          collection(db, 'leaderboard'),
          where('game_mode', '==', gameMode),
          orderBy('score', 'desc'),
          orderBy('total_time_left', 'desc'),
          limit(10)
        );
        const snapshot = await getDocs(q);
        const data = snapshot.docs.map(doc => doc.data());

        if (!cancelled) {
          if (data.length < 10) {
            setIsHighScore(true);
          } else {
            const threshold = data[9];
            if (
              score > threshold.score ||
              (score === threshold.score && totalTimeLeft > threshold.total_time_left)
            ) {
              setIsHighScore(true);
            }
          }
        }
      } catch (err) {
        console.error('Error checking high score:', err);
        if (!cancelled) {
          setIsHighScore(true);
        }
      } finally {
        if (!cancelled) {
          setCheckingScore(false);
        }
      }
    };

    checkHighScore();
    return () => {
      cancelled = true;
    };
  }, [score, totalTimeLeft, gameMode, selectedEra]);

  useEffect(() => {
    setDisplayScore(0);
    if (score === 0) return;
    let currentScore = 0;
    const timer = setInterval(() => {
      currentScore += 1;
      if (currentScore > score) {
        clearInterval(timer);
        setDisplayScore(score);
      } else {
        setDisplayScore(currentScore);
      }
    }, 90);
    return () => clearInterval(timer);
  }, [score]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = playerName.trim().slice(0, 20);
    if (!trimmedName || isSubmitting) return;

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      await onSaveScore(trimmedName);
    } catch {
      setSubmitError(t('rag.error'));
      setIsSubmitting(false);
    }
  };

  const getPresidentNameById = (id: number): string => {
    return allPresidents.find(p => p.id === id)?.name || t('feedback.unknown');
  };

  const renderAnswerSummary = (record: RoundRecord) => {
    const { guess, president, targetPresident } = record;

    if (guess.type === 'year') {
      if (guess.timedOut) {
        return (
          <span className="text-slate-400">
            <span className="text-amber-300 font-medium">{t('feedback.timeUp')}</span>
            <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
            <span>{t('end.correctYearValue', { year: guess.correctYear })}</span>
          </span>
        );
      }
      if (guess.isCorrect) {
        return (
          <span className="text-slate-300 tabular-nums">
            <span className="text-green-400 font-medium">{t('end.correctYearValue', { year: guess.correctYear })}</span>
            {guess.guessedYear !== guess.correctYear && (
              <>
                <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
                <span className="text-slate-400">{t('end.guessedValue', { guess: guess.guessedYear })}</span>
              </>
            )}
          </span>
        );
      }
      return (
        <span className="text-slate-300 tabular-nums">
          <span className="text-red-300">{t('end.guessedValue', { guess: guess.guessedYear })}</span>
          <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
          <span className="text-slate-200 font-medium">{t('end.correctYearValue', { year: guess.correctYear })}</span>
        </span>
      );
    }

    if (guess.type === 'fact') {
      if (guess.timedOut) {
        return (
          <span className="text-slate-400">
            <span className="text-amber-300 font-medium">{t('feedback.timeUp')}</span>
            <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
            <span className="text-slate-200 font-medium">{targetPresident.name}</span>
          </span>
        );
      }
      if (guess.isCorrect) {
        return <span className="text-green-400 font-medium">{t('end.identifiedCorrectly')}</span>;
      }
      return (
        <span className="text-slate-300">
          <span className="text-red-300">{t('end.guessedValue', { guess: getPresidentNameById(guess.guessedPresidentId) })}</span>
          <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
          <span className="text-slate-200 font-medium">{t('end.correctValue', { answer: targetPresident.name })}</span>
        </span>
      );
    }

    // president (Guess the Successor)
    const promptPrefix = t('end.successorTo', { name: president.name });
    if (guess.timedOut) {
      return (
        <span className="text-slate-400">
          <span>{promptPrefix}</span>
          <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
          <span className="text-amber-300 font-medium">{t('feedback.timeUp')}</span>
          <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
          <span className="text-slate-200 font-medium">{targetPresident.name}</span>
        </span>
      );
    }
    if (guess.isCorrect) {
      return (
        <span className="text-slate-300">
          <span className="text-slate-400">{promptPrefix}</span>
          <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
          <span className="text-green-400 font-medium">{targetPresident.name}</span>
        </span>
      );
    }
    return (
      <span className="text-slate-300">
        <span className="text-slate-400">{promptPrefix}</span>
        <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
        <span className="text-red-300">{t('end.guessedValue', { guess: getPresidentNameById(guess.guessedPresidentId) })}</span>
        <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
        <span className="text-slate-200 font-medium">{t('end.correctValue', { answer: targetPresident.name })}</span>
      </span>
    );
  };

  const hasRecordAchievement =
    outcomeSummary &&
    (outcomeSummary.isNewModeBest || outcomeSummary.isNewEraBest || outcomeSummary.isNewAllTimeStreak);

  return (
    <div className="w-full min-h-screen py-6 sm:py-10 px-3 sm:px-6 bg-slate-900 overflow-y-auto">
      <div className="max-w-3xl mx-auto space-y-5 animate-fade-in-up">
        {/* Top Summary Card */}
        <section className="text-center p-5 sm:p-8 bg-slate-800/85 backdrop-blur-lg rounded-2xl shadow-2xl border border-slate-700">
          <h2 className="text-3xl sm:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-amber-400 to-yellow-500 mb-1.5">
            {t('end.gameOver')}
          </h2>

          {/* Clean unboxed game context metadata */}
          <p className="text-xs sm:text-sm text-slate-400 mb-5 flex flex-wrap items-center justify-center gap-x-2">
            <span className="text-slate-200 font-medium">{t(MODE_LABEL_KEYS[gameMode])}</span>
            <span aria-hidden="true">·</span>
            <span className={eraConfig.accentColor}>{t(eraConfig.labelKey)}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{eraConfig.yearRangeLabel}</span>
          </p>

          {/* Metrics Row */}
          <div className="w-full bg-slate-900/50 rounded-xl border border-slate-700/70 grid grid-cols-3 divide-x divide-slate-700/70 mb-5">
            <div className="py-4 px-2">
              <p className="text-3xl sm:text-4xl font-bold text-green-400 tabular-nums">
                {displayScore}
                <span className="text-lg sm:text-xl text-slate-500 font-semibold">/{totalRounds}</span>
              </p>
              <p className="text-slate-400 mt-1 text-[11px] sm:text-xs font-medium">
                {t('scoreboard.score').split(':')[0]}
              </p>
            </div>
            <div className="py-4 px-2">
              <p className="text-3xl sm:text-4xl font-bold text-cyan-400 tabular-nums">{totalTimeLeft}s</p>
              <p className="text-slate-400 mt-1 text-[11px] sm:text-xs font-medium">
                {t('leaderboard.time')}
              </p>
            </div>
            <div className="py-4 px-2">
              <p className="text-3xl sm:text-4xl font-bold text-amber-400 tabular-nums flex items-center justify-center gap-1">
                <Flame className="w-5 h-5 sm:w-6 sm:h-6 text-amber-400 shrink-0" />
                <span>{outcomeSummary?.bestStreakInGame ?? 0}</span>
              </p>
              <p className="text-slate-400 mt-1 text-[11px] sm:text-xs font-medium">
                {t('end.bestStreakGame')}
              </p>
            </div>
          </div>

          {/* Local Personal Best / Streak Notification */}
          {hasRecordAchievement && (
            <div className="mb-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs sm:text-sm text-amber-300 font-semibold">
              <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                {outcomeSummary.isNewModeBest || outcomeSummary.isNewEraBest
                  ? t('end.newPersonalBest')
                  : t('end.newStreakRecord')}
              </span>
              {outcomeSummary.isNewAllTimeStreak && (outcomeSummary.isNewModeBest || outcomeSummary.isNewEraBest) && (
                <>
                  <span className="text-slate-500" aria-hidden="true">·</span>
                  <span>{t('end.newStreakRecord')}</span>
                </>
              )}
            </div>
          )}

          {/* Global Hall of Fame (All Eras) or Era Progress Notice */}
          {selectedEra === 'all' ? (
            checkingScore ? (
              <p className="text-slate-400 italic text-sm mb-5">{t('leaderboard.loading')}</p>
            ) : isHighScore ? (
              <form onSubmit={handleSubmit} className="mb-5 max-w-md mx-auto animate-fade-in">
                <p className="text-amber-400 font-bold text-base sm:text-lg mb-3 tracking-wide">
                  {t('end.globalTop10')}
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    autoFocus
                    type="text"
                    placeholder={t('end.enterName')}
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    disabled={isSubmitting}
                    className="flex-grow bg-slate-700 border border-slate-600 rounded-xl px-4 py-2.5 text-white text-sm focus:ring-2 focus:ring-amber-500 outline-none disabled:opacity-60"
                    maxLength={20}
                  />
                  <button
                    type="submit"
                    disabled={isSubmitting || !playerName.trim()}
                    className="bg-amber-600 hover:bg-amber-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold px-5 py-2.5 rounded-xl transition-all whitespace-nowrap text-sm"
                  >
                    {isSubmitting ? t('end.saving') : t('game.submit')}
                  </button>
                </div>
                {submitError && (
                  <p className="text-red-400 text-xs mt-2 font-medium" role="alert">
                    {submitError}
                  </p>
                )}
              </form>
            ) : (
              <p className="text-slate-400 text-sm mb-5">{t('end.greatEffort')}</p>
            )
          ) : (
            <p className="text-xs sm:text-sm text-slate-400 mb-5">
              {t('end.eraSavedLocally')}
            </p>
          )}

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onPlayAgain}
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold rounded-xl transition-all shadow-lg text-sm whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span>{t('end.playAgain')}</span>
            </button>
            <button
              type="button"
              onClick={onRestart}
              disabled={isSubmitting}
              className="px-5 py-2.5 bg-slate-700/70 hover:bg-slate-700 disabled:opacity-50 text-slate-200 hover:text-white font-semibold rounded-xl transition-colors text-sm whitespace-nowrap"
            >
              {t('leaderboard.back')}
            </button>
          </div>
        </section>

        {/* Round-by-Round Answer Review */}
        {rounds.length > 0 && (
          <section
            className="bg-slate-800/85 backdrop-blur-lg rounded-2xl shadow-xl border border-slate-700 overflow-hidden"
            aria-labelledby="round-review-heading"
          >
            <div className="px-4 sm:px-6 py-4 border-b border-slate-700/80 flex flex-wrap items-center justify-between gap-3">
              <div className="text-start">
                <h3 id="round-review-heading" className="text-base sm:text-lg font-bold text-white">
                  {t('end.roundReview')}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                  {t('end.reviewSummary', {
                    correct: score,
                    total: totalRounds,
                    missed: missedRounds.length,
                  })}
                </p>
              </div>

              {/* Segmented Filter Control */}
              <div
                className="inline-flex items-center p-1 bg-slate-900/80 rounded-lg border border-slate-700/80"
                role="tablist"
                aria-label={t('end.roundReview')}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={reviewFilter === 'all'}
                  onClick={() => setReviewFilter('all')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap tabular-nums ${
                    reviewFilter === 'all'
                      ? 'bg-slate-700 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t('end.filterAll', { count: rounds.length })}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={reviewFilter === 'missed'}
                  onClick={() => setReviewFilter('missed')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap tabular-nums ${
                    reviewFilter === 'missed'
                      ? 'bg-slate-700 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t('end.filterMissed', { count: missedRounds.length })}
                </button>
              </div>
            </div>

            {visibleRounds.length === 0 ? (
              <div className="px-6 py-10 text-center flex flex-col items-center justify-center gap-2">
                <CheckCircle2 className="w-8 h-8 text-green-400" />
                <p className="text-sm font-semibold text-slate-200">
                  {t('end.noMissedRounds')}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-700/60">
                {visibleRounds.map((record) => {
                  const { targetPresident, guess, roundNumber } = record;
                  const termLabel = `${targetPresident.termStart}–${
                    targetPresident.termEnd ?? t('review.present')
                  }`;

                  return (
                    <li
                      key={`${roundNumber}-${targetPresident.id}`}
                      className="px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-700/20 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Round index + status icon */}
                        <div className="flex flex-col items-center justify-center w-8 shrink-0 gap-1">
                          <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                            {String(roundNumber).padStart(2, '0')}
                          </span>
                          {guess.isCorrect ? (
                            <CheckCircle2
                              className="w-4 h-4 text-green-400"
                              aria-label={t('feedback.correct')}
                            />
                          ) : guess.timedOut ? (
                            <Clock
                              className="w-4 h-4 text-amber-400"
                              aria-label={t('feedback.timeUp')}
                            />
                          ) : (
                            <XCircle
                              className="w-4 h-4 text-red-400"
                              aria-label={t('feedback.incorrect')}
                            />
                          )}
                        </div>

                        {/* President portrait */}
                        <div className="w-10 h-12 rounded-md overflow-hidden bg-slate-900 border border-slate-700/80 shrink-0 flex items-center justify-center">
                          {targetPresident.imageUrl ? (
                            <img
                              src={targetPresident.imageUrl}
                              alt={targetPresident.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <span className="text-xs font-bold text-slate-500">
                              #{targetPresident.id}
                            </span>
                          )}
                        </div>

                        {/* Name, term, and answer breakdown */}
                        <div className="min-w-0 text-start">
                          <div className="flex flex-wrap items-baseline gap-x-2">
                            <span className="text-sm font-bold text-white truncate">
                              {targetPresident.name}
                            </span>
                            <span className="text-xs text-slate-500 tabular-nums">
                              {termLabel}
                            </span>
                          </div>
                          <div className="text-xs mt-0.5 leading-snug">
                            {renderAnswerSummary(record)}
                          </div>
                        </div>
                      </div>

                      {/* Direct Learn More & Career Tree links */}
                      <div className="flex items-center gap-2 shrink-0 sm:ms-2 ps-11 sm:ps-0">
                        <button
                          type="button"
                          onClick={() => onLearnMore(targetPresident)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-400/15 hover:bg-green-400/25 border border-green-400/40 text-green-300 text-xs font-semibold transition-colors whitespace-nowrap"
                          aria-label={`${t('feedback.learnMore')} - ${targetPresident.name}`}
                        >
                          <BookOpen className="w-3.5 h-3.5 shrink-0" />
                          <span>{t('feedback.learnMore')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onShowCareer(targetPresident)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/40 text-purple-200 text-xs font-semibold transition-colors whitespace-nowrap"
                          aria-label={`${t('review.careerTree')} - ${targetPresident.name}`}
                        >
                          <GitBranch className="w-3.5 h-3.5 shrink-0" />
                          <span>{t('review.careerTree')}</span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  );
};

export default EndScreen;