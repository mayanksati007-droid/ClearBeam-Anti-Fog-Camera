import React, {useState} from 'react';
import {Download, Share, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({compact = false}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-white/90 bg-gradient-to-b from-white to-[#DCEEFF] font-bold text-[#0A2547] shadow-[0_0_24px_rgba(125,211,252,0.4)] transition-all hover:to-[#EBF6FF] ${
          compact ? 'px-3.5 py-2 text-xs' : 'w-full px-5 py-3 text-sm'
        }`}
      >
        <Download className="h-4 w-4 shrink-0" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-black/12 bg-white/45 font-medium text-slate-900 transition-colors hover:bg-white/70 dark:border-sky-200/20 dark:bg-white/[0.08] dark:text-white dark:hover:bg-white/[0.14] ${
            compact ? 'px-3.5 py-2 text-xs' : 'w-full px-5 py-3 text-sm'
          }`}
        >
          <Share className="h-4 w-4 shrink-0" />
          Add to Home Screen
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#030A14]/72 p-4 backdrop-blur-md">
            <div className="w-full max-w-sm rounded-2xl border border-white/60 bg-white/86 p-6 text-slate-900 shadow-[0_24px_64px_rgba(2,10,24,0.55)] backdrop-blur-2xl dark:border-sky-200/22 dark:bg-[#09182C]/90 dark:text-white">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-xl font-semibold tracking-wide">
                  Install on iPhone
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close instructions"
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-black/5 dark:text-slate-400 dark:hover:bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                <li>1. Tap the Share button in the Safari toolbar.</li>
                <li>2. Scroll down and choose Add to Home Screen.</li>
                <li>3. Launch ClearBeam in landscape on your dash mount.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 min-h-[48px] w-full rounded-xl border border-white/90 bg-gradient-to-b from-white to-[#DCEEFF] py-3 text-sm font-bold text-[#0A2547] shadow-[0_0_24px_rgba(125,211,252,0.4)] transition-all hover:to-[#EBF6FF]"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
