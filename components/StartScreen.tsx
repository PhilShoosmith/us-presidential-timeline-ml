import React, { useState, useEffect, useMemo } from 'react';
import { EraId, President, GameMode, PlayerProgress } from '../types';
import { ERA_CONFIGS, getEraConfig } from '../constants';
import { getEraPresidents } from '../services/gameService';
import LanguageSelector from './LanguageSelector';
import ProgressPanel from './ProgressPanel';
import { useLanguage } from '../contexts/LanguageContext';
import { Lightbulb, RefreshCw, Volume2, VolumeX, Music, BarChart3, Flame, ChevronDown } from 'lucide-react';

interface StartScreenProps {
  onStart: (mode: GameMode) => void;
  presidents: President[];
  selectedEra: EraId;
  onSelectEra: (era: EraId) => void;
  progress: PlayerProgress;
  onResetProgress: () => void;
  onShowInstructions: () => void;
  onReview: () => void;
  onShowPrivacy: () => void;
  onShowTerms: () => void;
  onShowLeaderboard: () => void;
  isMuted?: boolean;
  onToggleMute?: () => void;
}

const StartScreen: React.FC<StartScreenProps> = ({ 
  onStart, 
  presidents,
  selectedEra,
  onSelectEra,
  progress,
  onResetProgress,
  onShowInstructions, 
  onReview, 
  onShowPrivacy, 
  onShowTerms, 
  onShowLeaderboard,
  isMuted = false,
  onToggleMute
}) => {
  const { t, language, getPresidentTranslation } = useLanguage();
  const [dailyFact, setDailyFact] = useState<President | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isProgressOpen, setIsProgressOpen] = useState(false);

  const activeEraConfig = useMemo(() => getEraConfig(selectedEra), [selectedEra]);
  const eraPresidentCount = useMemo(
    () => getEraPresidents(presidents, selectedEra).length,
    [presidents, selectedEra]
  );

  useEffect(() => {
    if (presidents.length > 0) {
      const today = new Date();
      const dateString = `${today.getFullYear()}-${today.getMonth()}-${today.getDate()}`;
      let hash = 0;
      for (let i = 0; i < dateString.length; i++) {
          hash = ((hash << 5) - hash) + dateString.charCodeAt(i);
          hash |= 0;
      }
      const index = Math.abs(hash) % presidents.length;
      setDailyFact(presidents[index]);
    }
  }, [presidents]);

  const handleRefreshFact = () => {
    if (presidents.length <= 1) return;
    setIsRefreshing(true);
    setTimeout(() => setIsRefreshing(false), 500);

    let nextPresident: President;
    do {
      const randomIndex = Math.floor(Math.random() * presidents.length);
      nextPresident = presidents[randomIndex];
    } while (nextPresident.id === dailyFact?.id);
    setDailyFact(nextPresident);
  };
  const allPortraits = presidents
    .map(president => ({ id: president.id, name: president.name, url: president.imageUrl }))
    .filter(p => p.url)
    .slice(0, 12);

  const animationDuration = Math.max(20, allPortraits.length * 4);

  const toleranceText =
    activeEraConfig.yearTolerance === 0
      ? t('era.exactYear')
      : t('era.toleranceYears', { years: activeEraConfig.yearTolerance });

  return (
    <div className="w-full min-h-[100dvh] flex flex-col items-center justify-between relative overflow-x-hidden py-2 sm:py-3 md:py-4 px-3 sm:px-4 select-none">
      <div className="fixed inset-0 flex items-center opacity-15 sm:opacity-20 scale-105 blur-sm pointer-events-none z-0 overflow-hidden">
        <div 
          className="flex-shrink-0 flex items-center animate-scroll-continuous"
          style={{ animationDuration: `${animationDuration}s`, willChange: 'transform' }}
        >
          {[...allPortraits, ...allPortraits].map((portrait, index) => (
            <div key={`${portrait.id}-${index}`} className="w-36 h-48 sm:w-48 sm:h-64 md:w-64 md:h-80 flex-shrink-0 mx-2">
              <img 
                src={portrait.url} 
                alt={portrait.name} 
                className="w-full h-full object-cover rounded-lg shadow-lg" 
                loading="lazy"
              />
            </div>
          ))}
        </div>
      </div>
      
      {/* Top Controls Bar */}
      <div className="w-full max-w-2xl flex items-center justify-between z-30 shrink-0 mb-1 sm:mb-2">
        <div>
          {onToggleMute && (
            <button
              onClick={onToggleMute}
              className="flex items-center gap-1.5 bg-slate-800/90 text-slate-300 hover:text-white border border-slate-700/80 rounded-lg px-2 sm:px-2.5 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 hover:bg-slate-700 transition-all shadow-md active:scale-95"
              title={isMuted ? t('start.unmuteAudio') : t('start.muteAudio')}
              aria-label={isMuted ? t('start.unmuteAudio') : t('start.muteAudio')}
            >
              {isMuted ? (
                <>
                  <VolumeX className="w-3.5 h-3.5 text-red-400" />
                  <span className="text-[11px] font-medium text-slate-400">{t('start.musicOff')}</span>
                </>
              ) : (
                <>
                  <Music className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
                  <span className="text-[11px] font-medium text-amber-300 hidden sm:inline">{t('start.musicOn')}</span>
                  <Volume2 className="w-3 h-3 text-amber-400/80" />
                </>
              )}
            </button>
          )}
        </div>
        <div className="relative">
          <LanguageSelector />
        </div>
      </div>
      
      {/* Center Main Content Area */}
      <div className="w-full flex-grow flex flex-col items-center justify-center z-10 my-auto max-w-xl">
        <div className="relative text-center p-3.5 sm:p-5 md:p-6 bg-slate-800/90 backdrop-blur-md rounded-2xl shadow-2xl border border-slate-700 w-full animate-fade-in-up">
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-indigo-300 to-purple-400 leading-tight mb-1">
            {t('start.title')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mb-3 font-light leading-snug">
            {t('start.subtitle')}
          </p>

          {/* Historical Era Selector */}
          <div className="mb-3 sm:mb-4 pb-3 border-b border-slate-700/60 text-start">
            <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
              <label
                htmlFor="historical-era-select"
                className="text-[11px] sm:text-xs font-semibold text-slate-300"
              >
                {t('era.selectEra')}
              </label>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {t('era.presidentCount', { count: eraPresidentCount })}
                <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
                {t('era.timerValue', { seconds: activeEraConfig.roundDurationSeconds })}
                <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
                {toleranceText}
              </span>
            </div>
            <div className="relative">
              <select
                id="historical-era-select"
                value={selectedEra}
                onChange={(e) => onSelectEra(e.target.value as EraId)}
                className="w-full appearance-none bg-slate-900/80 hover:bg-slate-900 text-white text-xs sm:text-sm font-semibold border border-slate-600/80 hover:border-slate-500 rounded-lg ps-3 pe-9 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors cursor-pointer"
              >
                {ERA_CONFIGS.map(era => {
                  const count = getEraPresidents(presidents, era.id).length;
                  return (
                    <option key={era.id} value={era.id} className="bg-slate-900 text-white">
                      {t(era.labelKey)} ({era.yearRangeLabel} : {count})
                    </option>
                  );
                })}
              </select>
              <ChevronDown
                className="w-4 h-4 text-slate-400 pointer-events-none absolute top-1/2 -translate-y-1/2 end-3"
                aria-hidden="true"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:gap-3 w-full items-stretch">
            <div className="flex flex-col gap-1.5 sm:gap-2 h-full">
              <h2 className="text-xs sm:text-sm md:text-base font-bold text-yellow-400 uppercase tracking-wider shrink-0">{t('start.learn')}</h2>
              <div className="flex flex-col flex-grow justify-between gap-1.5 sm:gap-2">
                <button 
                  onClick={onShowInstructions} 
                  className="w-full flex-1 flex items-center justify-center py-2.5 sm:py-3 px-2 bg-yellow-400 text-black font-bold text-xs sm:text-sm rounded-lg hover:bg-yellow-500 transition-all active:scale-[0.98] shadow"
                >
                  {t('start.howToPlay')}
                </button>
                <button 
                  onClick={onReview} 
                  className="w-full flex-1 flex items-center justify-center py-2.5 sm:py-3 px-2 bg-yellow-400 text-black font-bold text-xs sm:text-sm rounded-lg hover:bg-yellow-500 transition-all active:scale-[0.98] shadow"
                >
                  {t('start.reviewMode')}
                </button>
              </div>
            </div>
            <div className="flex flex-col gap-1.5 sm:gap-2 h-full">
              <h2 className="text-xs sm:text-sm md:text-base font-bold text-blue-400 uppercase tracking-wider shrink-0">{t('start.play')}</h2>
              <button onClick={() => onStart('fact')} className="w-full flex-1 flex items-center justify-center py-1.5 sm:py-2.5 px-2 bg-blue-600 text-white font-bold text-xs sm:text-sm rounded-lg hover:bg-blue-700 transition-all active:scale-[0.98] shadow">{t('start.guessPresident')}</button>
              <button onClick={() => onStart('year')} className="w-full flex-1 flex items-center justify-center py-1.5 sm:py-2.5 px-2 bg-blue-600 text-white font-bold text-xs sm:text-sm rounded-lg hover:bg-blue-700 transition-all active:scale-[0.98] shadow">{t('start.guessYear')}</button>
              <button onClick={() => onStart('president')} className="w-full flex-1 flex items-center justify-center py-1.5 sm:py-2.5 px-2 bg-blue-600 text-white font-bold text-xs sm:text-sm rounded-lg hover:bg-blue-700 transition-all active:scale-[0.98] shadow">{t('start.guessSuccessor')}</button>
            </div>
          </div>
          
          <div className="mt-3 sm:mt-4 pt-2.5 border-t border-slate-700/60 flex flex-wrap justify-center items-center gap-3 sm:gap-5 text-slate-300 font-bold text-xs sm:text-sm">
            <button
              type="button"
              onClick={() => setIsProgressOpen(true)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900/60 hover:bg-slate-900 border border-slate-700/70 text-slate-200 hover:text-white transition-all active:scale-95 whitespace-nowrap"
            >
              <BarChart3 className="w-4 h-4 text-cyan-400 shrink-0" />
              <span>{t('progress.title')}</span>
              {progress.bestAnswerStreak > 0 && (
                <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-amber-300 tabular-nums">
                  <span className="text-slate-600 mx-0.5" aria-hidden="true">·</span>
                  <Flame className="w-3.5 h-3.5 text-amber-400" />
                  {progress.currentAnswerStreak > 0 ? progress.currentAnswerStreak : progress.bestAnswerStreak}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onShowLeaderboard}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900/60 hover:bg-slate-900 border border-slate-700/70 text-slate-200 hover:text-white transition-all active:scale-95 whitespace-nowrap"
              title={t('start.hallOfFame')}
            >
              <span>{t('start.hallOfFame')} {language === 'ar' ? '←' : '→'}</span>
              <span className="text-lg leading-none" aria-hidden="true">🥇</span>
            </button>
          </div>
        </div>

        {dailyFact && (
          <div className="mt-2 sm:mt-3 w-full animate-fade-in-up" style={{ animationDelay: '0.3s' }}>
            <div className="bg-slate-800/90 backdrop-blur-md rounded-xl p-2.5 sm:p-3 border border-slate-700/80 shadow-xl flex items-center gap-2 sm:gap-3">
              <div className="bg-amber-500/20 p-1.5 sm:p-2 rounded-full shrink-0">
                <Lightbulb className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400" />
              </div>
              <div className="text-start flex-grow min-w-0">
                <div className="flex items-center justify-between gap-1 mb-0.5">
                  <h3 className="text-[11px] sm:text-xs font-bold text-amber-400 tracking-wide uppercase truncate">
                    {t('start.dailyHistoricalFact')}
                  </h3>
                  <button
                    onClick={handleRefreshFact}
                    className="shrink-0 flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded bg-slate-700/60 hover:bg-slate-700 text-slate-300 hover:text-amber-300 text-[10px] sm:text-xs font-medium border border-slate-600/60 transition-all active:scale-95"
                    title={t('start.refreshFact')}
                    aria-label={t('start.refreshFact')}
                  >
                    <RefreshCw className={`w-3 h-3 transition-transform duration-500 ${isRefreshing ? 'rotate-180 text-amber-400' : ''}`} />
                    <span className="hidden sm:inline">{t('start.refreshFact')}</span>
                  </button>
                </div>
                <p className="text-[11px] sm:text-xs text-slate-300 leading-snug">
                  <span className="italic">"{getPresidentTranslation(dailyFact.id, 'context', dailyFact.context)}"</span>{' '}
                  <span className="text-slate-400">—&nbsp;{dailyFact.name}</span>
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="mt-2 shrink-0 flex flex-wrap justify-center items-center gap-x-4 sm:gap-x-6 gap-y-1 text-[11px] sm:text-xs text-slate-400 z-20">
          <button onClick={onShowPrivacy} className="hover:text-blue-400 transition-colors underline underline-offset-2">{t('start.privacyPolicy')}</button>
          <button onClick={onShowTerms} className="hover:text-blue-400 transition-colors underline underline-offset-2">{t('start.termsOfService')}</button>
          <a href="mailto:historicaltimelines4@gmail.com?subject=US Presidents Timeline&body=BODY" className="hover:text-blue-400 transition-colors underline underline-offset-2">{t('start.feedback')}</a>
      </div>

      <ProgressPanel
        isOpen={isProgressOpen}
        onClose={() => setIsProgressOpen(false)}
        progress={progress}
        allPresidents={presidents}
        selectedEra={selectedEra}
        onSelectEra={onSelectEra}
        onResetProgress={onResetProgress}
      />
    </div>
  );
};

export default StartScreen;