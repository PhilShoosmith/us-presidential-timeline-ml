import React, { useState, useEffect } from 'react';
import { EraId, GameMode, PlayerProgress, President } from '../types';
import { ERA_CONFIGS } from '../constants';
import { getEraPresidents } from '../services/gameService';
import { getModeEraKey } from '../services/progressService';
import { useLanguage } from '../contexts/LanguageContext';
import { Trophy, Flame, Target, RotateCcw, Check, X } from 'lucide-react';

interface ProgressPanelProps {
  isOpen: boolean;
  onClose: () => void;
  progress: PlayerProgress;
  allPresidents: President[];
  selectedEra: EraId;
  onSelectEra: (era: EraId) => void;
  onResetProgress: () => void;
}

const GAME_MODES: { mode: GameMode; labelKey: string }[] = [
  { mode: 'fact', labelKey: 'start.guessPresident' },
  { mode: 'year', labelKey: 'start.guessYear' },
  { mode: 'president', labelKey: 'start.guessSuccessor' },
];

const ProgressPanel: React.FC<ProgressPanelProps> = ({
  isOpen,
  onClose,
  progress,
  allPresidents,
  selectedEra,
  onSelectEra,
  onResetProgress,
}) => {
  const { t } = useLanguage();
  const [bestsScope, setBestsScope] = useState<'overall' | 'era'>('overall');
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setConfirmReset(false);
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (selectedEra === 'all') {
      setBestsScope('overall');
    }
  }, [selectedEra]);

  if (!isOpen) return null;

  const overallAccuracy =
    progress.totalQuestions > 0
      ? Math.round((progress.totalCorrect / progress.totalQuestions) * 100)
      : null;

  const getMasteryTierKey = (pct: number, gamesPlayed: number): string => {
    if (gamesPlayed === 0 && pct === 0) return 'progress.tierUnexplored';
    if (pct >= 100) return 'progress.tierMastered';
    if (pct >= 75) return 'progress.tierHistorian';
    if (pct >= 40) return 'progress.tierScholar';
    return 'progress.tierNovice';
  };

  const getEraName = (eraId: EraId): string => {
    const cfg = ERA_CONFIGS.find(e => e.id === eraId) || ERA_CONFIGS[0];
    return t(cfg.labelKey);
  };

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[100] flex items-center justify-center p-3 sm:p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="progress-panel-title"
    >
      <div
        className="bg-slate-800 border border-slate-700 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col animate-scale-in overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <header className="px-5 py-4 border-b border-slate-700 flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2
              id="progress-panel-title"
              className="text-xl sm:text-2xl font-bold text-white truncate"
            >
              {t('progress.title')}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {t('progress.savedLocally')}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700/70 transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            aria-label={t('instructions.close')}
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Scrollable Body */}
        <div className="p-5 space-y-6 overflow-y-auto custom-scrollbar">
          {/* Headline KPI Strip */}
          <section aria-label={t('progress.overview')}>
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-700/70 bg-slate-900/50 rounded-xl border border-slate-700/70">
              <div className="p-3.5 text-center">
                <p className="text-2xl sm:text-3xl font-bold text-white tabular-nums">
                  {progress.totalGamesPlayed}
                </p>
                <p className="text-xs text-slate-400 mt-1">{t('progress.gamesPlayed')}</p>
              </div>
              <div className="p-3.5 text-center">
                <p className="text-2xl sm:text-3xl font-bold text-cyan-400 tabular-nums">
                  {overallAccuracy !== null ? `${overallAccuracy}%` : '—'}
                </p>
                <p className="text-xs text-slate-400 mt-1">{t('progress.accuracy')}</p>
              </div>
              <div className="p-3.5 text-center">
                <p className="text-2xl sm:text-3xl font-bold text-amber-400 tabular-nums flex items-center justify-center gap-1">
                  <Flame className="w-5 h-5 text-amber-400 shrink-0" />
                  <span>{progress.currentAnswerStreak}</span>
                </p>
                <p className="text-xs text-slate-400 mt-1">{t('progress.currentStreak')}</p>
              </div>
              <div className="p-3.5 text-center">
                <p className="text-2xl sm:text-3xl font-bold text-green-400 tabular-nums flex items-center justify-center gap-1">
                  <Trophy className="w-5 h-5 text-green-400 shrink-0" />
                  <span>{progress.bestAnswerStreak}</span>
                </p>
                <p className="text-xs text-slate-400 mt-1">{t('progress.bestStreak')}</p>
              </div>
            </div>
          </section>

          {/* Personal Bests */}
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
                <Target className="w-4 h-4 text-blue-400 shrink-0" />
                <span>{t('progress.personalBests')}</span>
              </h3>
              {selectedEra !== 'all' && (
                <div className="inline-flex items-center p-0.5 bg-slate-900/80 rounded-lg border border-slate-700/80">
                  <button
                    type="button"
                    onClick={() => setBestsScope('overall')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      bestsScope === 'overall'
                        ? 'bg-slate-700 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {t('progress.allTime')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBestsScope('era')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate max-w-[140px] ${
                      bestsScope === 'era'
                        ? 'bg-slate-700 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {getEraName(selectedEra)}
                  </button>
                </div>
              )}
            </div>

            <div className="divide-y divide-slate-700/60 border border-slate-700/70 rounded-xl bg-slate-900/40">
              {GAME_MODES.map(({ mode, labelKey }) => {
                const best =
                  bestsScope === 'era' && selectedEra !== 'all'
                    ? progress.personalBestsByModeAndEra[getModeEraKey(mode, selectedEra)]
                    : progress.personalBestsByMode[mode];
                return (
                  <div
                    key={mode}
                    className="px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-100 truncate">
                        {t(labelKey)}
                      </p>
                      {best ? (
                        <p className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-1.5">
                          <span>{getEraName(best.eraId)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {t('progress.timeLeftValue', { time: best.totalTimeLeft })}
                          </span>
                        </p>
                      ) : (
                        <p className="text-xs text-slate-500 mt-0.5">
                          {t('progress.notPlayedYet')}
                        </p>
                      )}
                    </div>
                    <div className="text-end shrink-0">
                      {best ? (
                        <span className="text-lg font-bold text-green-400 tabular-nums">
                          {best.score}
                          <span className="text-slate-500 text-sm font-medium">
                            /{best.totalRounds}
                          </span>
                        </span>
                      ) : (
                        <span className="text-sm text-slate-600 tabular-nums">—</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Per-Era Mastery */}
          <section>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-sm font-bold text-slate-200">
                {t('progress.eraMastery')}
              </h3>
              <span className="text-xs text-slate-400">
                {t('progress.presidentsMasteredHint')}
              </span>
            </div>

            <div className="divide-y divide-slate-700/60 border border-slate-700/70 rounded-xl bg-slate-900/40">
              {ERA_CONFIGS.map(era => {
                const eraPresidents = getEraPresidents(allPresidents, era.id);
                const totalInEra = eraPresidents.length;
                const record = progress.eraMastery[era.id];
                const masteredCount = Math.min(totalInEra, record.masteredPresidentIds.length);
                const masteryPct = totalInEra > 0 ? Math.round((masteredCount / totalInEra) * 100) : 0;
                const eraAccuracy =
                  record.totalQuestions > 0
                    ? Math.round((record.totalCorrect / record.totalQuestions) * 100)
                    : null;
                const tierKey = getMasteryTierKey(masteryPct, record.gamesPlayed);
                const isActiveEra = selectedEra === era.id;

                return (
                  <div key={era.id} className="px-4 py-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span className={`text-sm font-semibold ${era.accentColor}`}>
                            {t(era.labelKey)}
                          </span>
                          <span className="text-xs text-slate-500 tabular-nums">
                            {era.yearRangeLabel}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400 mt-0.5">
                          <span className="font-medium text-slate-300">{t(tierKey)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {t('progress.masteredCount', {
                              mastered: masteredCount,
                              total: totalInEra,
                            })}
                          </span>
                          {eraAccuracy !== null && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {t('progress.accuracyValue', { pct: eraAccuracy })}
                              </span>
                            </>
                          )}
                          {record.gamesPlayed > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {t('progress.bestValue', {
                                  score: record.bestScore,
                                  total: record.bestTotalRounds || 10,
                                })}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          onSelectEra(era.id);
                          onClose();
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 ${
                          isActiveEra
                            ? 'bg-blue-600/25 text-blue-300 border border-blue-500/50'
                            : 'bg-slate-700/70 hover:bg-slate-700 text-slate-200'
                        }`}
                      >
                        {isActiveEra && <Check className="w-3.5 h-3.5" />}
                        <span>{isActiveEra ? t('progress.selected') : t('progress.selectEra')}</span>
                      </button>
                    </div>

                    {/* Progress bar */}
                    <div className="flex items-center gap-2.5">
                      <div className="flex-grow h-2 bg-slate-800 rounded-full overflow-hidden border border-slate-700/60">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${era.barColor}`}
                          style={{ width: `${masteryPct}%` }}
                        />
                      </div>
                      <span className="text-xs font-semibold text-slate-300 tabular-nums w-9 text-end shrink-0">
                        {masteryPct}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Footer */}
        <footer className="px-5 py-3.5 border-t border-slate-700 flex items-center justify-between gap-3 shrink-0 bg-slate-800/90">
          <div>
            {progress.totalGamesPlayed > 0 || progress.totalQuestions > 0 ? (
              confirmReset ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-red-300">{t('progress.confirmResetPrompt')}</span>
                  <button
                    type="button"
                    onClick={() => {
                      onResetProgress();
                      setConfirmReset(false);
                    }}
                    className="px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    {t('progress.confirmResetYes')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-2.5 py-1 rounded-md bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap"
                  >
                    {t('review.cancel')}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-red-300 transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t('progress.reset')}</span>
                </button>
              )
            ) : null}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
          >
            {t('instructions.close')}
          </button>
        </footer>
      </div>
    </div>
  );
};

export default ProgressPanel;
