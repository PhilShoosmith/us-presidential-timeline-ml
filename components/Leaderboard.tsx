import React, { useState, useEffect, useRef } from 'react';
import { LeaderboardEntry, GameMode } from '../types';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, where, orderBy, limit, getDocs, Timestamp } from 'firebase/firestore';
import { useLanguage } from '../contexts/LanguageContext';
import Confetti from './Confetti';

interface LeaderboardProps {
  onBack: () => void;
  isMuted?: boolean;
  onToggleMute?: () => void;
}

const Leaderboard: React.FC<LeaderboardProps> = ({ onBack, isMuted: externalMuted, onToggleMute }) => {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<GameMode>('fact');
  const [timeFilter, setTimeFilter] = useState<'last_week' | 'last_month' | 'all_time'>('all_time');
  const [scores, setScores] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [localMuted, setLocalMuted] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const isMuted = externalMuted !== undefined ? externalMuted : localMuted;

  useEffect(() => {
    const audio = new Audio('https://upload.wikimedia.org/wikipedia/commons/6/65/Star_Spangled_Banner_instrumental.ogg');
    audio.loop = true;
    audio.volume = 0.2; // Play softly
    audio.muted = isMuted;
    audioRef.current = audio;

    if (!isMuted) {
      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch(err => {
          if (err.name !== 'AbortError') {
            console.error('Audio playback failed:', err);
          }
        });
      }
    }

    return () => {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = isMuted;
    if (isMuted) {
      audio.pause();
    } else if (audio.paused) {
      audio.play().catch(err => {
        if (err.name !== 'AbortError') {
          console.error('Audio playback failed:', err);
        }
      });
    }
  }, [isMuted]);

  const toggleMute = () => {
    if (onToggleMute) {
      onToggleMute();
    } else {
      setLocalMuted(prev => !prev);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const fetchScores = async () => {
      setLoading(true);
      setError(null);
      try {
        if (!db) {
          if (!cancelled) {
            setError(t('leaderboard.loadError'));
            setLoading(false);
          }
          return;
        }
        
        let data: any[] = [];
        
        if (timeFilter === 'all_time') {
          const q = query(
            collection(db, 'leaderboard'),
            where('game_mode', '==', activeTab),
            orderBy('score', 'desc'),
            orderBy('total_time_left', 'desc'),
            limit(10)
          );
          const snapshot = await getDocs(q);
          data = snapshot.docs.map(doc => doc.data());
        } else {
          const now = new Date();
          const cutoffDate = new Date();
          if (timeFilter === 'last_week') {
            cutoffDate.setDate(now.getDate() - 7);
          } else if (timeFilter === 'last_month') {
            cutoffDate.setMonth(now.getMonth() - 1);
          }

          try {
            // Bounded date-filtered query so reads scale with recent activity, not all-time size
            const dateQuery = query(
              collection(db, 'leaderboard'),
              where('game_mode', '==', activeTab),
              where('created_at', '>=', Timestamp.fromDate(cutoffDate)),
              orderBy('created_at', 'desc'),
              limit(200)
            );
            const snapshot = await getDocs(dateQuery);
            data = snapshot.docs.map(doc => doc.data());
          } catch (queryErr: any) {
            // Graceful bounded fallback if a composite index on (game_mode, created_at) is unavailable
            if (queryErr?.code === 'failed-precondition') {
              const fallbackQuery = query(
                collection(db, 'leaderboard'),
                where('game_mode', '==', activeTab),
                orderBy('score', 'desc'),
                orderBy('total_time_left', 'desc'),
                limit(200)
              );
              const snapshot = await getDocs(fallbackQuery);
              data = snapshot.docs.map(doc => doc.data()).filter(row => {
                if (!row.created_at) return false;
                const dateObj = row.created_at.toDate ? row.created_at.toDate() : new Date(row.created_at);
                return dateObj >= cutoffDate;
              });
            } else {
              throw queryErr;
            }
          }

          // Sort top scores: score DESC, total_time_left DESC
          data.sort((a, b) => {
            if (b.score !== a.score) {
              return (b.score || 0) - (a.score || 0);
            }
            return (b.total_time_left || 0) - (a.total_time_left || 0);
          });

          data = data.slice(0, 10);
        }
        
        const formattedData: LeaderboardEntry[] = data.map(row => {
          let dateObj = new Date();
          if (row.created_at) {
             dateObj = row.created_at.toDate ? row.created_at.toDate() : new Date(row.created_at);
          }
          return {
            name: row.name,
            score: row.score,
            totalTimeLeft: row.total_time_left,
            date: dateObj.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })
          };
        });

        if (!cancelled) {
          setScores(formattedData);
          setError(null);
        }
      } catch (err: any) {
        try {
          handleFirestoreError(err, OperationType.LIST, 'leaderboard');
        } catch {
          // Structured error logged; show user-friendly state below
        }
        if (!cancelled) {
          setError(t('leaderboard.loadError'));
          setScores([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchScores();
    return () => {
      cancelled = true;
    };
  }, [activeTab, timeFilter, retryCount, t]);

  const getTabTitle = (mode: GameMode) => {
    if (mode === 'fact') return t('start.guessPresident');
    if (mode === 'year') return t('start.guessYear');
    return t('start.guessSuccessor');
  };

  const getTimeTabTitle = (filter: 'last_week' | 'last_month' | 'all_time') => {
    if (filter === 'last_week') return t('leaderboard.lastWeek') || 'Last Week';
    if (filter === 'last_month') return t('leaderboard.lastMonth') || 'Last Month';
    return t('leaderboard.allTime') || 'All-Time Greats';
  };

  return (
    <div className="w-full min-h-screen bg-slate-900 flex items-center justify-center p-2 sm:p-4">
      <Confetti />
      <div className="w-full max-w-4xl bg-slate-800/80 backdrop-blur-xl rounded-2xl sm:rounded-[2.5rem] shadow-2xl border border-slate-700 p-3.5 sm:p-6 md:p-8 flex flex-col animate-scale-in">
        <header className="flex flex-col md:flex-row justify-between items-center mb-4 sm:mb-8 gap-3 sm:gap-4">
          <h1 className="text-xl sm:text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-yellow-400 to-amber-600 text-center md:text-left md:flex-1 whitespace-nowrap">
            🏆 {t('leaderboard.title')}
          </h1>

          <nav className="flex flex-wrap justify-center gap-1 bg-slate-900/40 p-1 rounded-xl border border-slate-700/50 flex-shrink-0">
            {(['last_week', 'last_month', 'all_time'] as const).map(filter => (
              <button
                key={filter}
                onClick={() => setTimeFilter(filter)}
                className={`py-1 px-2 sm:px-3 rounded-lg font-bold text-[9px] sm:text-[10px] uppercase tracking-wider transition-all ${
                  timeFilter === filter 
                    ? 'bg-slate-700 text-amber-400 shadow-sm' 
                    : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-300'
                }`}
              >
                {getTimeTabTitle(filter)}
              </button>
            ))}
          </nav>

          <div className="flex gap-2 sm:gap-4 md:flex-1 justify-center md:justify-end">
            <button 
              onClick={toggleMute} 
              className="w-10 h-10 flex items-center justify-center bg-slate-700 hover:bg-slate-600 rounded-xl transition-all text-xl shrink-0"
              title={isMuted ? t('start.unmuteAudio') : t('start.muteAudio')}
              aria-label={isMuted ? t('start.unmuteAudio') : t('start.muteAudio')}
            >
              {isMuted ? '🔇' : '🔊'}
            </button>
            <button onClick={onBack} className="px-4 sm:px-6 py-2 bg-slate-700 hover:bg-slate-600 rounded-xl font-bold transition-all text-sm sm:text-base whitespace-nowrap">
              {t('leaderboard.back')}
            </button>
          </div>
        </header>

        <nav className="flex flex-col sm:flex-row gap-2 mb-8 bg-slate-900/50 p-2 rounded-2xl border border-slate-700">
          {(['fact', 'year', 'president'] as GameMode[]).map(mode => (
            <button
              key={mode}
              onClick={() => setActiveTab(mode)}
              className={`flex-1 py-2 sm:py-3 px-2 sm:px-4 rounded-xl font-black text-xs sm:text-sm uppercase tracking-wide sm:tracking-widest transition-all ${
                activeTab === mode 
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg' 
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {getTabTitle(mode)}
            </button>
          ))}
        </nav>

        <div className="flex-grow bg-slate-900/40 rounded-2xl sm:rounded-3xl border border-slate-700/50 overflow-hidden">
          <table className="w-full text-left border-collapse table-fixed">
            <thead>
              <tr className="bg-slate-800/50 text-slate-400 text-[9px] sm:text-xs uppercase tracking-wider sm:tracking-[0.15em] font-black">
                <th className="w-[12%] sm:w-[10%] px-1.5 sm:px-3 md:px-4 py-2 sm:py-3.5 text-center">{t('leaderboard.rank')}</th>
                <th className="w-[32%] sm:w-[36%] px-1.5 sm:px-3 md:px-4 py-2 sm:py-3.5 truncate">{t('leaderboard.name')}</th>
                <th className="w-[18%] sm:w-[16%] px-1 sm:px-2 md:px-4 py-2 sm:py-3.5 text-center">{t('scoreboard.score').split(':')[0]}</th>
                <th className="w-[18%] sm:w-[18%] px-1 sm:px-2 md:px-4 py-2 sm:py-3.5 text-center truncate">{t('leaderboard.time')}</th>
                <th className="w-[20%] sm:w-[20%] px-1 sm:px-2 md:px-4 py-2 sm:py-3.5 text-center truncate">{t('leaderboard.date')}</th>
              </tr>
            </thead>
            <tbody className="text-[11px] sm:text-sm md:text-base">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-2 sm:px-4 md:px-6 py-10 sm:py-12 text-center text-slate-500 animate-pulse text-xs sm:text-sm">
                    {t('leaderboard.loading')}
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 sm:py-12 text-center">
                    <p className="text-red-400 font-medium text-xs sm:text-sm mb-3" role="alert">
                      {error}
                    </p>
                    <button
                      type="button"
                      onClick={() => setRetryCount(c => c + 1)}
                      className="px-4 py-1.5 bg-slate-700 hover:bg-slate-600 text-white font-semibold rounded-lg text-xs sm:text-sm transition-colors"
                    >
                      {t('leaderboard.retry')}
                    </button>
                  </td>
                </tr>
              ) : scores.length > 0 ? (
                scores.map((entry, idx) => (
                  <tr key={idx} className={`border-b border-slate-700/40 transition-colors hover:bg-slate-700/20 ${idx < 3 ? 'text-white font-bold' : 'text-slate-300'}`}>
                    <td className="px-1.5 sm:px-3 md:px-4 py-2 sm:py-3 text-center whitespace-nowrap">
                      {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
                    </td>
                    <td className="px-1.5 sm:px-3 md:px-4 py-2 sm:py-3 truncate font-medium text-slate-200" title={entry.name}>
                      {entry.name}
                    </td>
                    <td className="px-1 sm:px-2 md:px-4 py-2 sm:py-3 text-center text-green-400 font-bold whitespace-nowrap">
                      {entry.score}
                    </td>
                    <td className="px-1 sm:px-2 md:px-4 py-2 sm:py-3 text-center text-cyan-400 whitespace-nowrap text-[10px] sm:text-sm">
                      {entry.totalTimeLeft}s
                    </td>
                    <td className="px-1 sm:px-2 md:px-4 py-2 sm:py-3 text-center text-slate-400 text-[9px] sm:text-xs whitespace-nowrap font-mono">
                      {entry.date}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="px-2 sm:px-4 md:px-6 py-10 sm:py-12 text-center text-slate-500 font-medium italic text-xs sm:text-sm">
                    {t('leaderboard.noScores')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default Leaderboard;