import { Download, Share, Smartphone, X } from 'lucide-react';
import React, { useState } from 'react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`${
          compact ? 'h-9 px-2.5 text-[11px]' : 'h-10 px-3.5 text-xs'
        } inline-flex items-center gap-1.5 rounded-xl bg-blue-700 text-white font-semibold hover:bg-blue-800 whitespace-nowrap shrink-0`}
        aria-label="Install app on device"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{compact ? 'Install' : 'Install App'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`${
            compact ? 'h-9 px-2.5 text-[11px]' : 'h-10 px-3 text-xs'
          } inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 text-blue-800 font-semibold hover:bg-blue-100 whitespace-nowrap shrink-0`}
          aria-label="Install on iPhone or iPad"
        >
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
          <span>{compact ? 'Install' : 'Install on iOS'}</span>
        </button>

        {showIOSGuide ? (
          <div
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Install VastraFlow on iPhone or iPad"
          >
            <div className="bg-white w-full max-w-sm rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">Install on iPhone / iPad</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="text-sm text-slate-700 space-y-2.5 list-decimal list-inside">
                <li>
                  Open this app in <strong>Safari</strong>.
                </li>
                <li>
                  Tap the <Share className="w-4 h-4 inline text-blue-700 -mt-0.5" />{' '}
                  <strong>Share</strong> button at the bottom of Safari.
                </li>
                <li>
                  Scroll down and tap <strong>Add to Home Screen</strong>.
                </li>
                <li>
                  Tap <strong>Add</strong> — the app opens full-screen like a native app with no
                  security warnings.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full h-11 bg-slate-900 text-white text-sm font-semibold rounded-xl"
              >
                Got it
              </button>
            </div>
          </div>
        ) : null}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 md:bottom-4 left-4 right-4 md:right-auto z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg">
      <span className="h-2 w-2 rounded-full bg-white animate-pulse shrink-0" />
      <span>Offline Mode — Billing, stock & Girvi keep working from saved data.</span>
    </div>
  );
};
