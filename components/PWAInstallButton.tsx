import React, { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useLanguage } from '../contexts/LanguageContext';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { t } = useLanguage();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (!showIOSGuide) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowIOSGuide(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showIOSGuide]);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 border border-blue-500/80 px-2.5 py-1 text-xs font-semibold text-white shadow-md transition-all active:scale-95 focus:outline-none focus:ring-2 focus:ring-blue-400"
        title={t('pwa.installApp')}
        aria-label={t('pwa.installApp')}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="text-[11px] whitespace-nowrap">{t('pwa.installApp')}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="flex items-center gap-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-700/80 px-2.5 py-1 text-xs font-medium text-blue-300 hover:text-white shadow-md transition-all active:scale-95 focus:outline-none focus:ring-2 focus:ring-blue-400"
          title={t('pwa.installIOS')}
          aria-label={t('pwa.installIOS')}
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span className="text-[11px] whitespace-nowrap">{t('pwa.installIOS')}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-fade-in"
            onClick={() => setShowIOSGuide(false)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-pwa-guide-title"
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-slate-800 border border-slate-700 p-5 shadow-2xl text-start animate-scale-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 id="ios-pwa-guide-title" className="text-base font-bold text-amber-300 flex items-center gap-2">
                  <Share className="w-4 h-4 text-blue-400 shrink-0" />
                  <span>{t('pwa.iosTitle')}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition-colors"
                  aria-label={t('pwa.close')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2 text-sm text-slate-200 list-decimal list-inside mb-4 leading-relaxed">
                <li>{t('pwa.iosStep1')}</li>
                <li>{t('pwa.iosStep2')}</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-lg bg-blue-600 hover:bg-blue-700 py-2 text-sm font-semibold text-white transition-colors"
              >
                {t('pwa.close')}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
