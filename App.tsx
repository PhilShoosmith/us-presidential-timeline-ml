import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import {
  President,
  GameState,
  AnyLastGuess,
  GameMode,
  EraId,
  RoundRecord,
  PlayerProgress,
  GameOutcomeSummary,
} from './types';
import {
  getGamePresidents,
  getEraPresidents,
  allPresidents,
  getSuccessorGamePresidents,
} from './services/gameService';
import {
  ROUNDS_PER_GAME,
  ROUND_DURATION_SECONDS,
  HISTORICAL_PERIODS,
  getEraConfig,
} from './constants';
import {
  loadProgress,
  recordCompletedGame,
  resetProgress as resetLocalProgress,
} from './services/progressService';
import StartScreen from './components/StartScreen';
import { OfflineIndicator } from './components/OfflineIndicator';
import Scoreboard from './components/Scoreboard';
import PresidentCard from './components/PresidentCard';
import Timeline from './components/Timeline';
import Feedback from './components/Feedback';
import EndScreen from './components/EndScreen';
import RAGModal from './components/RAGModal';
import CareerTreeModal from './components/CareerTreeModal';
import Confetti from './components/Confetti';
import NextPresidentGuesser from './components/NextPresidentGuesser';
import ReviewScreen from './components/ReviewScreen';
import FactGuesser from './components/FactGuesser';
import PrivacyPolicy from './components/PrivacyPolicy';
import TermsOfService from './components/TermsOfService';
import Leaderboard from './components/Leaderboard';
import Instructions from './components/Instructions';
import { db, handleFirestoreError, OperationType } from './lib/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { soundService } from './services/soundService';
import { fetchPresidentOverview } from './services/overviewService';

import { useLanguage, Language } from './contexts/LanguageContext';

interface GroundingSource {
  uri: string;
  title: string;
}

const periodToGradientMap: { [key: string]: string } = {
  'Early Republic': 'from-cyan-800',
  'Civil War & Industrialization': 'from-amber-800',
  'The American Century': 'from-indigo-800',
  'Modern America': 'from-rose-800',
};

const DynamicBackground: React.FC<{ period: (typeof HISTORICAL_PERIODS)[0] | null }> = ({ period }) => {
  return (
    <div className="fixed inset-0 -z-10 bg-slate-900">
      {HISTORICAL_PERIODS.map(p => (
        <div 
          key={p.name} 
          className={
            `absolute inset-0 bg-gradient-to-br ${periodToGradientMap[p.name]} to-slate-900 transition-opacity duration-1000 ease-in-out
             ${period?.name === p.name ? 'opacity-30' : 'opacity-0'}`
          } 
        />
      ))}
    </div>
  );
};

const App: React.FC = () => {
  const [gameState, setGameState] = useState<GameState>('start');
  const [gameMode, setGameMode] = useState<GameMode>('year');
  const [selectedEra, setSelectedEra] = useState<EraId>('all');
  const [allPresidentsData] = useState<President[]>(allPresidents);
  const [gamePresidentIds, setGamePresidentIds] = useState<number[]>([]);
  const [roundHistory, setRoundHistory] = useState<RoundRecord[]>([]);
  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress());
  const [gameOutcomeSummary, setGameOutcomeSummary] = useState<GameOutcomeSummary | null>(null);
  const hasRecordedCurrentGameRef = useRef<boolean>(false);

  const activeEraConfig = useMemo(() => getEraConfig(selectedEra), [selectedEra]);
  const eraPresidents = useMemo(
    () => getEraPresidents(allPresidentsData, selectedEra),
    [allPresidentsData, selectedEra]
  );

  const [currentRound, setCurrentRound] = useState<number>(0);
  const [score, setScore] = useState<number>(0);
  const [totalTimeLeft, setTotalTimeLeft] = useState<number>(0);
  const [lastGuess, setLastGuess] = useState<AnyLastGuess | null>(null);
  const [timeLeft, setTimeLeft] = useState<number>(ROUND_DURATION_SECONDS);
  const timeLeftRef = useRef<number>(timeLeft);
  useEffect(() => {
    timeLeftRef.current = timeLeft;
  }, [timeLeft]);

  const [typedYear, setTypedYear] = useState<string>('');
  const [isAdmin] = useState<boolean>(false);
  const [adminViewIndex] = useState<number>(0);
  const timerIdRef = useRef<number | null>(null);

  const [isGuessingInProgress, setIsGuessingInProgress] = useState(false);
  const [guessFeedback, setGuessFeedback] = useState<{ type: 'president' | 'year', value: number, isCorrect: boolean } | null>(null);

  const [isRagModalOpen, setIsRagModalOpen] = useState<boolean>(false);
  const [ragContent, setRagContent] = useState<{ title: string; text: string; imageUrl?: string; presidentId?: number; language?: Language; } | null>(null);
  const [ragSources, setRagSources] = useState<GroundingSource[]>([]);
  const [isRagLoading, setIsRagLoading] = useState<boolean>(false);

  const [isCareerTreeOpen, setIsCareerTreeOpen] = useState<boolean>(false);
  const [selectedCareerPresident, setSelectedCareerPresident] = useState<President | null>(null);

  const [isInstructionsOpen, setIsInstructionsOpen] = useState<boolean>(false);
  const [showConfetti, setShowConfetti] = useState<boolean>(false);

  const { t, language } = useLanguage();

  const presidents = useMemo(() =>
    gamePresidentIds
      .map(id => allPresidentsData.find(m => m.id === id))
      .filter((m): m is President => m !== undefined),
    [gamePresidentIds, allPresidentsData]
  );

  const totalRounds = presidents.length > 0 ? presidents.length : ROUNDS_PER_GAME;

  const [isSoundMuted, setIsSoundMuted] = useState<boolean>(() => soundService.getMuted());
  const toggleSoundMute = useCallback(() => {
    const newMuted = soundService.toggleMute();
    setIsSoundMuted(newMuted);
  }, []);

  // Automatically play opening background music ("The Stars and Stripes Forever") on opening screen
  useEffect(() => {
    if (gameState === 'start' && !isInstructionsOpen) {
      soundService.playOpeningMusic();
    } else {
      soundService.pauseOpeningMusic();
    }
    return () => {
      soundService.pauseOpeningMusic();
    };
  }, [gameState, isInstructionsOpen]);

  const clearTimer = useCallback(() => {
    if (timerIdRef.current) {
      clearInterval(timerIdRef.current);
      timerIdRef.current = null;
    }
    soundService.stopTimerSound();
  }, []);

  const handleOpenLearnMore = useCallback(async (p: President) => {
    setIsRagModalOpen(true);
    setIsRagLoading(true);
    setRagSources([]);
    setRagContent({ title: p.name, text: '', imageUrl: p.imageUrl, presidentId: p.id, language });
    try {
      const result = await fetchPresidentOverview({
        presidentId: p.id,
        presidentName: p.name,
        language,
        useGoogleSearch: true,
        detailedPrompt: false,
      });
      setRagContent({
        title: p.name,
        text: result.text,
        imageUrl: p.imageUrl,
        presidentId: p.id,
        language: result.language,
      });
      setRagSources(result.sources);
    } catch {
      setRagContent({ title: p.name, text: t('rag.error'), imageUrl: p.imageUrl, presidentId: p.id, language });
    } finally {
      setIsRagLoading(false);
    }
  }, [language, t]);

  const handleOpenCareerTree = useCallback((p: President) => {
    setSelectedCareerPresident(p);
    setIsCareerTreeOpen(true);
  }, []);

  const handleResetProgress = useCallback(() => {
    setProgress(resetLocalProgress());
  }, []);

  const startGame = useCallback((mode: GameMode, eraOverride?: EraId) => {
    const eraToUse = eraOverride ?? selectedEra;
    const eraCfg = getEraConfig(eraToUse);
    soundService.resume();
    soundService.stopOpeningMusic();
    setShowConfetti(false);
    setGameMode(mode);
    const gamePresidents = (mode === 'year' || mode === 'fact')
      ? getGamePresidents(allPresidentsData, eraToUse)
      : getSuccessorGamePresidents(allPresidentsData, eraToUse);
    setGamePresidentIds(gamePresidents.map(m => m.id));
    setRoundHistory([]);
    setGameOutcomeSummary(null);
    hasRecordedCurrentGameRef.current = false;
    setCurrentRound(0);
    setScore(0);
    setTotalTimeLeft(0);
    setTimeLeft(eraCfg.roundDurationSeconds);
    setLastGuess(null);
    setTypedYear('');
    setGameState('playing');
  }, [allPresidentsData, selectedEra]);

  const handleShowLeaderboard = useCallback(() => setGameState('leaderboard'), []);
  const handleShowPrivacy = useCallback(() => setGameState('privacy'), []);
  const handleShowTerms = useCallback(() => setGameState('terms'), []);
  const handleBackToStart = useCallback(() => {
    clearTimer();
    soundService.stopTimerSound();
    setGameState('start');
  }, [clearTimer]);

  const handleYearGuess = useCallback((guessedYear: number) => {
    if (isGuessingInProgress || !presidents[currentRound]) return;
    clearTimer();
    setIsGuessingInProgress(true);

    const currentPres = presidents[currentRound];
    const correctYear = currentPres.termStart;
    const timedOut = guessedYear === 0 || Number.isNaN(guessedYear);
    const isCorrect = !timedOut && Math.abs(guessedYear - correctYear) <= activeEraConfig.yearTolerance;
    const remainingTime = timeLeftRef.current;

    if (timedOut) {
      soundService.playIncorrectSound();
      const guessObj: AnyLastGuess = { type: 'year', isCorrect: false, guessedYear: 0, correctYear, timedOut: true };
      setTotalTimeLeft(prev => prev + remainingTime);
      setLastGuess(guessObj);
      setRoundHistory(prev => [
        ...prev,
        {
          roundNumber: currentRound + 1,
          president: currentPres,
          targetPresident: currentPres,
          guess: guessObj,
          timeRemaining: remainingTime,
        },
      ]);
      setGameState('feedback');
      setIsGuessingInProgress(false);
      return;
    }

    setGuessFeedback({ type: 'year', value: guessedYear, isCorrect });
    if (isCorrect) {
      soundService.playCorrectSound();
    } else {
      soundService.playIncorrectSound();
    }

    setTimeout(() => {
      if (isCorrect) {
        setScore(prevScore => prevScore + 1);
        setShowConfetti(true);
      }
      const guessObj: AnyLastGuess = { type: 'year', isCorrect, guessedYear, correctYear, timedOut: false };
      setTotalTimeLeft(prev => prev + remainingTime);
      setLastGuess(guessObj);
      setRoundHistory(prev => [
        ...prev,
        {
          roundNumber: currentRound + 1,
          president: currentPres,
          targetPresident: currentPres,
          guess: guessObj,
          timeRemaining: remainingTime,
        },
      ]);
      setGameState('feedback');
      setIsGuessingInProgress(false);
      setGuessFeedback(null);
    }, 1200);
  }, [isGuessingInProgress, presidents, currentRound, clearTimer, activeEraConfig.yearTolerance]);

  const handlePresidentGuess = useCallback((guessedPresidentId: number) => {
    if (isGuessingInProgress || !presidents[currentRound]) return;
    clearTimer();
    setIsGuessingInProgress(true);

    const currentPres = presidents[currentRound];
    const currentPresidentInFullList = allPresidentsData.findIndex(m => m.id === currentPres.id);
    const correctSuccessor = allPresidentsData[currentPresidentInFullList + 1];
    if (!correctSuccessor) {
      setIsGuessingInProgress(false);
      return;
    }
    const correctPresidentId = correctSuccessor.id;
    const timedOut = guessedPresidentId === 0;
    const isCorrect = !timedOut && guessedPresidentId === correctPresidentId;
    const remainingTime = timeLeftRef.current;

    if (timedOut) {
      soundService.playIncorrectSound();
      const guessObj: AnyLastGuess = {
        type: 'president',
        isCorrect: false,
        guessedPresidentId,
        correctPresidentId,
        timedOut: true,
      };
      setTotalTimeLeft(prev => prev + remainingTime);
      setLastGuess(guessObj);
      setRoundHistory(prev => [
        ...prev,
        {
          roundNumber: currentRound + 1,
          president: currentPres,
          targetPresident: correctSuccessor,
          guess: guessObj,
          timeRemaining: remainingTime,
        },
      ]);
      setGameState('feedback');
      setIsGuessingInProgress(false);
      return;
    }

    setGuessFeedback({ type: 'president', value: guessedPresidentId, isCorrect });
    if (isCorrect) {
      soundService.playCorrectSound();
    } else {
      soundService.playIncorrectSound();
    }

    setTimeout(() => {
      if (isCorrect) {
        setScore(prevScore => prevScore + 1);
        setShowConfetti(true);
      }
      const guessObj: AnyLastGuess = {
        type: 'president',
        isCorrect,
        guessedPresidentId,
        correctPresidentId,
        timedOut: false,
      };
      setTotalTimeLeft(prev => prev + remainingTime);
      setLastGuess(guessObj);
      setRoundHistory(prev => [
        ...prev,
        {
          roundNumber: currentRound + 1,
          president: currentPres,
          targetPresident: correctSuccessor,
          guess: guessObj,
          timeRemaining: remainingTime,
        },
      ]);
      setGameState('feedback');
      setIsGuessingInProgress(false);
      setGuessFeedback(null);
    }, 1200);
  }, [isGuessingInProgress, presidents, currentRound, clearTimer, allPresidentsData]);

  const handleFactGuess = useCallback((guessedPresidentId: number) => {
    if (isGuessingInProgress || !presidents[currentRound]) return;
    clearTimer();
    setIsGuessingInProgress(true);

    const currentPres = presidents[currentRound];
    const correctPresidentId = currentPres.id;
    const timedOut = guessedPresidentId === 0;
    const isCorrect = !timedOut && guessedPresidentId === correctPresidentId;
    const remainingTime = timeLeftRef.current;

    if (timedOut) {
      soundService.playIncorrectSound();
      const guessObj: AnyLastGuess = {
        type: 'fact',
        isCorrect: false,
        guessedPresidentId,
        correctPresidentId,
        timedOut: true,
      };
      setTotalTimeLeft(prev => prev + remainingTime);
      setLastGuess(guessObj);
      setRoundHistory(prev => [
        ...prev,
        {
          roundNumber: currentRound + 1,
          president: currentPres,
          targetPresident: currentPres,
          guess: guessObj,
          timeRemaining: remainingTime,
        },
      ]);
      setGameState('feedback');
      setIsGuessingInProgress(false);
      return;
    }

    setGuessFeedback({ type: 'president', value: guessedPresidentId, isCorrect });
    if (isCorrect) {
      soundService.playCorrectSound();
    } else {
      soundService.playIncorrectSound();
    }

    setTimeout(() => {
      if (isCorrect) {
        setScore(prevScore => prevScore + 1);
        setShowConfetti(true);
      }
      const guessObj: AnyLastGuess = {
        type: 'fact',
        isCorrect,
        guessedPresidentId,
        correctPresidentId,
        timedOut: false,
      };
      setTotalTimeLeft(prev => prev + remainingTime);
      setLastGuess(guessObj);
      setRoundHistory(prev => [
        ...prev,
        {
          roundNumber: currentRound + 1,
          president: currentPres,
          targetPresident: currentPres,
          guess: guessObj,
          timeRemaining: remainingTime,
        },
      ]);
      setGameState('feedback');
      setIsGuessingInProgress(false);
      setGuessFeedback(null);
    }, 1200);
  }, [isGuessingInProgress, presidents, currentRound, clearTimer]);

  useEffect(() => {
    const roundDuration = activeEraConfig.roundDurationSeconds;
    if (gameState === 'playing' && !isAdmin) {
      setTimeLeft(roundDuration);
      soundService.updateTimerSound(roundDuration, roundDuration);
      timerIdRef.current = window.setInterval(() => {
        setTimeLeft(prev => {
          if (prev <= 1) {
            soundService.updateTimerSound(0, roundDuration);
            if (gameMode === 'year') handleYearGuess(0);
            else if (gameMode === 'president') handlePresidentGuess(0);
            else handleFactGuess(0);
            return 0;
          }
          const nextVal = prev - 1;
          soundService.updateTimerSound(nextVal, roundDuration);
          return nextVal;
        });
      }, 1000);
    } else {
      clearTimer();
      soundService.stopTimerSound();
    }
    return () => {
      clearTimer();
      soundService.stopTimerSound();
    };
  }, [
    gameState,
    currentRound,
    isAdmin,
    gameMode,
    activeEraConfig.roundDurationSeconds,
    handleYearGuess,
    handlePresidentGuess,
    handleFactGuess,
    clearTimer,
  ]);

  const nextRound = useCallback(() => {
    setShowConfetti(false);
    if (currentRound + 1 < totalRounds) {
      setCurrentRound(prev => prev + 1);
      setLastGuess(null);
      setTypedYear('');
      setGameState('playing');
    } else {
      if (!hasRecordedCurrentGameRef.current) {
        hasRecordedCurrentGameRef.current = true;
        const { progress: nextProgress, summary } = recordCompletedGame({
          gameMode,
          eraId: selectedEra,
          rounds: roundHistory,
          score,
          totalTimeLeft,
        });
        setProgress(nextProgress);
        setGameOutcomeSummary(summary);
      }
      setGameState('end');
    }
  }, [currentRound, totalRounds, gameMode, selectedEra, roundHistory, score, totalTimeLeft]);

  const saveHighScore = useCallback(async (name: string) => {
    const cleanName = name.trim().slice(0, 20);
    if (!cleanName) {
      throw new Error('Player name is required');
    }
    const clampedScore = Math.max(0, Math.min(ROUNDS_PER_GAME, Math.round(score)));
    const clampedTimeLeft = Math.max(
      0,
      Math.min(ROUNDS_PER_GAME * ROUND_DURATION_SECONDS, Math.round(totalTimeLeft))
    );

    if (!db) {
      setGameState('leaderboard');
      return;
    }

    try {
      await addDoc(collection(db, 'leaderboard'), {
        name: cleanName,
        score: clampedScore,
        total_time_left: clampedTimeLeft,
        game_mode: gameMode,
        created_at: serverTimestamp()
      });
      setGameState('leaderboard');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'leaderboard');
    }
  }, [score, totalTimeLeft, gameMode]);

  const currentPresident = isAdmin ? allPresidentsData[adminViewIndex] : presidents[currentRound];
  const currentPeriod = useMemo(() => {
    if (!currentPresident) return null;
    return HISTORICAL_PERIODS.find(p => currentPresident.termStart >= p.start && currentPresident.termStart < p.end) || null;
  }, [currentPresident]);

  const incorrectCount = useMemo(
    () => roundHistory.filter(r => !r.guess.isCorrect).length,
    [roundHistory]
  );

  const renderGameScreen = () => {
    switch (gameState) {
      case 'start':
        return (
          <StartScreen 
            onStart={startGame} 
            presidents={allPresidentsData}
            selectedEra={selectedEra}
            onSelectEra={setSelectedEra}
            progress={progress}
            onResetProgress={handleResetProgress}
            onShowInstructions={() => setIsInstructionsOpen(true)} 
            onReview={() => setGameState('review')} 
            onShowPrivacy={handleShowPrivacy} 
            onShowTerms={handleShowTerms} 
            onShowLeaderboard={handleShowLeaderboard}
            isMuted={isSoundMuted}
            onToggleMute={toggleSoundMute}
          />
        );
      case 'privacy':
        return <PrivacyPolicy onBack={handleBackToStart} />;
      case 'terms':
        return <TermsOfService onBack={handleBackToStart} />;
      case 'leaderboard':
        return <Leaderboard onBack={handleBackToStart} isMuted={isSoundMuted} onToggleMute={toggleSoundMute} />;
      case 'review':
        return <ReviewScreen presidents={allPresidentsData} onBack={handleBackToStart} />;
      case 'end':
        return (
          <EndScreen
            score={score}
            totalRounds={totalRounds}
            totalTimeLeft={totalTimeLeft}
            gameMode={gameMode}
            selectedEra={selectedEra}
            rounds={roundHistory}
            allPresidents={allPresidentsData}
            outcomeSummary={gameOutcomeSummary}
            onPlayAgain={() => startGame(gameMode, selectedEra)}
            onRestart={handleBackToStart}
            onSaveScore={saveHighScore}
            onLearnMore={handleOpenLearnMore}
            onShowCareer={handleOpenCareerTree}
          />
        );
      case 'playing':
      case 'feedback': {
        if (!currentPresident) return null;
        const isSuccessorMode = gameMode === 'president';
        return (
          <div className={`w-full mx-auto px-3 sm:px-6 lg:px-8 flex flex-col items-center justify-start min-h-[100dvh] ${
            isSuccessorMode
              ? 'max-w-3xl pt-[4.5rem] sm:pt-[5.5rem] pb-10 sm:pb-12'
              : gameMode === 'year'
                ? 'max-w-7xl pt-16 sm:pt-24 md:pt-28 pb-3 sm:pb-4'
                : 'max-w-7xl pt-20 sm:pt-24 pb-4'
          }`}>
            <Scoreboard 
              score={score} 
              incorrect={incorrectCount} 
              round={currentRound + 1} 
              totalRounds={totalRounds} 
              timeLeft={timeLeft}
              roundDuration={activeEraConfig.roundDurationSeconds}
              isAdmin={isAdmin}
              isMuted={isSoundMuted}
              onToggleMute={toggleSoundMute}
            />
            <div className={`w-full flex ${
              isSuccessorMode
                ? 'flex-col items-center justify-start gap-3 sm:gap-4 mt-1'
                : gameMode === 'year'
                  ? 'flex-col sm:flex-row items-center justify-center gap-2 sm:gap-6 lg:gap-8 mt-1 sm:mt-4'
                  : 'flex-col md:flex-row md:items-start md:justify-center gap-2 sm:gap-4 lg:gap-8 mt-1 sm:mt-2'
            }`}>
              {(gameState === 'feedback' || (gameState === 'playing' && gameMode !== 'fact')) && (
                <div className={`flex justify-center flex-shrink-0 ${
                  isSuccessorMode
                    ? 'w-full'
                    : gameMode === 'year'
                      ? 'w-auto'
                      : 'w-full md:justify-end md:w-1/2 lg:w-auto'
                }`}>
                  <PresidentCard 
                    president={currentPresident} 
                    showTerm={gameState === 'feedback' || isAdmin} 
                    compact={!isSuccessorMode}
                    successorLayout={isSuccessorMode}
                  />
                </div>
              )}
              <div className={`flex flex-col justify-center ${
                isSuccessorMode
                  ? 'w-full max-w-2xl mx-auto'
                  : gameMode === 'year'
                    ? 'w-full max-w-xs sm:max-w-sm mt-1 sm:mt-0'
                    : 'w-full md:w-1/2 lg:max-w-md mt-2 md:mt-0 justify-start'
              }`}>
                {gameState === 'feedback' && lastGuess ? (
                  <Feedback 
                    lastGuess={lastGuess} 
                    onNext={nextRound} 
                    president={currentPresident} 
                    onLearnMore={handleOpenLearnMore} 
                    onShowCareer={handleOpenCareerTree}
                    allPresidents={allPresidentsData} 
                    onStop={handleBackToStart} 
                  />
                ) : (
                   <>
                    {gameMode === 'year' && (
                       <div className="p-2.5 sm:p-3.5 bg-slate-800/50 rounded-xl sm:rounded-2xl border border-slate-700/50 shadow-md">
                        <p className="text-xs sm:text-sm text-slate-300 font-light mb-1 text-center">
                          {t('game.placePresident', { name: currentPresident.name })}
                        </p>
                        <p className="text-[11px] text-slate-400 text-center mb-2 tabular-nums">
                          <span className={activeEraConfig.accentColor}>{t(activeEraConfig.labelKey)}</span>
                          <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
                          <span>
                            {activeEraConfig.yearTolerance === 0
                              ? t('era.exactYear')
                              : t('era.toleranceYears', { years: activeEraConfig.yearTolerance })}
                          </span>
                        </p>
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const parsed = parseInt(typedYear, 10);
                            if (!Number.isNaN(parsed)) handleYearGuess(parsed);
                          }}
                          className="flex flex-row items-center gap-2 w-full"
                        >
                            <input
                              type="number"
                              min={activeEraConfig.timelineStart}
                              max={activeEraConfig.timelineEnd}
                              value={typedYear}
                              onChange={(e) => setTypedYear(e.target.value)}
                              placeholder={t('game.year')}
                              className="bg-slate-700/50 border border-slate-600 rounded-lg px-3 py-1.5 text-white w-full text-center text-sm sm:text-base tabular-nums"
                              disabled={isGuessingInProgress}
                            />
                            <button
                              type="submit"
                              className="w-auto px-4 sm:px-5 py-1.5 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700 text-sm sm:text-base whitespace-nowrap disabled:opacity-50"
                              disabled={isGuessingInProgress || !typedYear.trim()}
                            >
                              {t('game.submit')}
                            </button>
                        </form>
                       </div>
                    )}
                    {gameMode === 'president' && (
                       <div className="w-full max-w-xl mx-auto p-3.5 sm:p-5 bg-slate-800/80 backdrop-blur-sm rounded-2xl border border-slate-700 shadow-2xl">
                        <p className="text-sm sm:text-lg text-slate-100 font-medium mb-2.5 sm:mb-3 text-center">
                          {t('game.whoWasSuccessor', { name: currentPresident.name })}
                        </p>
                        <NextPresidentGuesser
                          key={currentPresident.id}
                          presidents={allPresidentsData}
                          onSubmit={handlePresidentGuess}
                          disabled={isGuessingInProgress}
                          guessFeedback={guessFeedback?.type === 'president' ? { ...guessFeedback, type: 'president' as const } : null}
                        />
                       </div>
                    )}
                    {gameMode === 'fact' && (
                      <FactGuesser
                        correctPresident={currentPresident}
                        allPresidents={eraPresidents}
                        onSubmit={handleFactGuess}
                        disabled={isGuessingInProgress}
                        guessFeedback={guessFeedback?.type === 'president' ? { ...guessFeedback, type: 'president' as const } : null}
                      />
                    )}
                   </>
                )}
              </div>
            </div>
            {gameMode === 'year' && (
              <div className="w-full mt-2 sm:mt-3">
                 <Timeline
                   onGuess={handleYearGuess}
                   disabled={gameState === 'feedback' || isGuessingInProgress}
                   lastGuess={lastGuess?.type === 'year' ? lastGuess : null}
                   allPresidents={presidents}
                   guessFeedback={guessFeedback?.type === 'year' ? { ...guessFeedback, type: 'year' as const } : null}
                   timelineStart={activeEraConfig.timelineStart}
                   timelineEnd={activeEraConfig.timelineEnd}
                   tickStep={activeEraConfig.timelineTickStep}
                   yearTolerance={activeEraConfig.yearTolerance}
                 />
              </div>
            )}
          </div>
        );
      }
      default: return null;
    }
  };

  return (
    <main className="min-h-screen w-full text-white font-sans flex items-center justify-center relative">
      <DynamicBackground period={['start', 'end', 'leaderboard', 'review', 'privacy', 'terms'].includes(gameState) ? null : currentPeriod} />
      {showConfetti && <Confetti />}
      {isInstructionsOpen && <Instructions onClose={() => setIsInstructionsOpen(false)} />}
      {renderGameScreen()}
      <RAGModal isOpen={isRagModalOpen} isLoading={isRagLoading} content={ragContent} sources={ragSources} onClose={() => setIsRagModalOpen(false)} />
      <CareerTreeModal 
        isOpen={isCareerTreeOpen} 
        onClose={() => setIsCareerTreeOpen(false)} 
        president={selectedCareerPresident} 
        allPresidents={allPresidentsData} 
        onSelectPresident={(p) => setSelectedCareerPresident(p)} 
      />
      <OfflineIndicator />
    </main>
  );
};

export default App;