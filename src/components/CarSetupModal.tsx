import {Car, Smartphone, Tablet, X} from 'lucide-react';
import {PWAInstallButton} from './PWAInstallButton';

interface CarSetupModalProps {
  open: boolean;
  onClose: () => void;
}

export function CarSetupModal({open, onClose}: CarSetupModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-black/10 bg-white text-slate-900 shadow-2xl dark:border-white/10 dark:bg-[#11151B] dark:text-[#F4F6F8]"
      >
        <div className="flex items-center justify-between border-b border-black/8 px-6 py-4 dark:border-white/10">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-wide">
              In-Car Setup Guide
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              How to display ClearBeam on CarPlay, Android Auto, and dash mounts
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close setup guide"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-black/5 dark:text-slate-300 dark:hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          <div className="space-y-1.5 border-b border-black/8 pb-4 dark:border-white/10">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <Car className="h-4 w-4 text-amber-500" />
              <span>Apple CarPlay</span>
            </div>
            <p className="text-xs leading-relaxed">
              Standard iOS CarPlay blocks web browsers while driving for safety. To display a
              browser camera feed on your dash screen, open ClearBeam inside a CarPlay AI Box,
              aftermarket HDMI/Android head unit browser, or mount your iPhone horizontally in
              CarPlay Layout mode.
            </p>
          </div>

          <div className="space-y-1.5 border-b border-black/8 pb-4 dark:border-white/10">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <Tablet className="h-4 w-4 text-amber-500" />
              <span>Android Auto &amp; Android Automotive</span>
            </div>
            <p className="text-xs leading-relaxed">
              On built-in Android Automotive OS vehicles or aftermarket head units, open this URL
              directly in Chromium/Vivaldi and switch to Android Auto Layout. On standard phone-projected
              Android Auto, use a supported parked browser utility or install the app to a
              landscape windshield mount.
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <Smartphone className="h-4 w-4 text-amber-500" />
              <span>Driver Safety Note</span>
            </div>
            <p className="text-xs leading-relaxed">
              Digital dehazing improves screen contrast on misty camera feeds but never replaces
              direct line-of-sight driving, fog lights, and safe reduced speeds. Adjust settings
              only while safely parked.
            </p>
          </div>

          <div className="pt-1">
            <PWAInstallButton />
          </div>
        </div>
      </div>
    </div>
  );
}
