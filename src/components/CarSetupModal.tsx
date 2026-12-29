import {useState} from 'react';
import {Car, Check, Copy, ExternalLink, Monitor, Share2, Smartphone, Tablet, X} from 'lucide-react';
import {PWAInstallButton} from './PWAInstallButton';

interface CarSetupModalProps {
  open: boolean;
  onClose: () => void;
}

interface DirectLinkPreset {
  id: string;
  label: string;
  subtitle: string;
  query: string;
  icon: 'car' | 'tablet' | 'mobile' | 'desktop';
}

const DIRECT_LINKS: DirectLinkPreset[] = [
  {
    id: 'easy',
    label: 'Easy View (Simple Layout)',
    subtitle: 'Clear labeled buttons and Crash Guard controls for everyone',
    query: '?layout=easy&cam=front&preset=clear',
    icon: 'desktop',
  },
  {
    id: 'browser',
    label: 'Browser / Tablet View',
    subtitle: 'Fullscreen anti-fog feed for desktop or tablet',
    query: '?layout=fullscreen&cam=front&preset=clear',
    icon: 'desktop',
  },
  {
    id: 'carplay',
    label: 'Apple CarPlay Mode',
    subtitle: 'Left vertical dock sized for CarPlay screens',
    query: '?layout=carplay&cam=front&preset=clear',
    icon: 'car',
  },
  {
    id: 'android-auto',
    label: 'Android Auto Mode',
    subtitle: 'Bottom control rail sized for Android head units',
    query: '?layout=android-auto&cam=front&preset=clear',
    icon: 'tablet',
  },
  {
    id: 'mobile-cam',
    label: 'Mobile Rear Camera',
    subtitle: 'Launches outward phone lens directly on open',
    query: '?layout=fullscreen&source=camera&facing=environment&preset=clear',
    icon: 'mobile',
  },
  {
    id: 'back-cam',
    label: 'Back / Reverse Camera',
    subtitle: 'Auto-mirrored rear feed with distance bars',
    query: '?layout=carplay&cam=rear&preset=clear',
    icon: 'car',
  },
  {
    id: 'quad-nv',
    label: 'All 4 Cameras + Night Vision',
    subtitle: 'Quad surround grid with IR night enhancement',
    query: '?layout=carplay&cam=quad&nv=ir-mono',
    icon: 'tablet',
  },
];

function getBaseAppUrl() {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}${window.location.pathname}`;
}

export function CarSetupModal({open, onClose}: CarSetupModalProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!open) return null;

  const baseUrl = getBaseAppUrl();
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopy = async (id: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleShare = async (title: string, url: string) => {
    try {
      await navigator.share({title: `ClearBeam · ${title}`, url});
    } catch {
      // User dismissed share sheet
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030A14]/70 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-white/60 bg-white/80 text-slate-900 shadow-[0_24px_64px_rgba(2,10,24,0.52),inset_0_1px_0_rgba(255,255,255,0.65)] backdrop-blur-2xl dark:border-sky-200/22 dark:bg-[#09182C]/84 dark:text-[#F4F6F8] dark:shadow-[0_24px_64px_rgba(2,10,24,0.65),inset_0_1px_0_rgba(255,255,255,0.14)]"
      >
        <div className="flex items-center justify-between border-b border-black/8 px-6 py-4 dark:border-sky-200/15">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-wide">
              Direct Links &amp; In-Car Setup
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Open ClearBeam directly in any browser, CarPlay display, Android Auto unit, phone, or
              tablet.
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
          {/* Direct Device Launch Links */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Direct Launch Links
            </h3>
            <div className="divide-y divide-black/8 rounded-xl border border-black/10 dark:divide-white/10 dark:border-white/10">
              {DIRECT_LINKS.map((item) => {
                const fullUrl = `${baseUrl}${item.query}`;
                const Icon =
                  item.icon === 'car'
                    ? Car
                    : item.icon === 'mobile'
                      ? Smartphone
                      : item.icon === 'desktop'
                        ? Monitor
                        : Tablet;
                const copied = copiedId === item.id;
                return (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <Icon className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-300" />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                          {item.label}
                        </div>
                        <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {item.subtitle}
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleCopy(item.id, fullUrl)}
                        className="flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-black/[0.04] px-3 text-xs font-semibold text-slate-800 hover:bg-black/[0.08] dark:bg-white/[0.07] dark:text-white dark:hover:bg-white/[0.12]"
                      >
                        {copied ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-sky-600 dark:text-sky-300" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                      {canShare && (
                        <button
                          type="button"
                          onClick={() => void handleShare(item.label, fullUrl)}
                          aria-label={`Share ${item.label}`}
                          className="flex h-[38px] w-[38px] items-center justify-center rounded-lg bg-black/[0.04] text-slate-700 hover:bg-black/[0.08] dark:bg-white/[0.07] dark:text-slate-200 dark:hover:bg-white/[0.12]"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <a
                        href={fullUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${item.label}`}
                        className="flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-white/90 bg-gradient-to-b from-white to-[#DCEEFF] text-[#0A2547] shadow-[0_0_16px_rgba(125,211,252,0.34)] transition-all hover:to-[#EBF6FF]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <div className="space-y-1.5 border-b border-black/8 pb-4 dark:border-white/10">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <Car className="h-4 w-4 text-sky-600 dark:text-sky-300" />
              <span>Apple CarPlay</span>
            </div>
            <p className="text-xs leading-relaxed">
              Standard iOS CarPlay restricts live web browsers while driving. Open the CarPlay Mode
              link inside a CarPlay AI Box, aftermarket HDMI/Android head unit browser, or on a
              landscape windshield-mounted iPhone or iPad.
            </p>
          </div>

          <div className="space-y-1.5 border-b border-black/8 pb-4 dark:border-sky-200/15">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <Tablet className="h-4 w-4 text-sky-600 dark:text-sky-300" />
              <span>Android Auto &amp; Android Automotive</span>
            </div>
            <p className="text-xs leading-relaxed">
              On Android Automotive OS or aftermarket Android head units, open the Android Auto Mode
              link directly in Chrome/Vivaldi and bookmark or install it as a standalone app.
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
