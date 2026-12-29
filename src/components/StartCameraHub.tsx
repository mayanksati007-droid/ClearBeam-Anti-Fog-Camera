import React, {useRef, useState} from 'react';
import {
  Camera,
  Check,
  ChevronsLeftRight,
  CloudFog,
  CloudRain,
  Droplet,
  Image as ImageIcon,
  Moon,
  Play,
  Share2,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Sunrise,
  Wind,
  X,
} from 'lucide-react';
import {DEMO_SCENES} from '../constants';
import {FogPresetId} from '../types';
import {DynamicFogBackground} from './DynamicFogBackground';

interface StartCameraHubProps {
  open: boolean;
  dehazeStrength: number;
  onDehazeChange: (val: number) => void;
  activePreset: FogPresetId;
  onSelectPreset: (id: FogPresetId) => void;
  autoCrashGuard: boolean;
  onToggleAutoCrashGuard: (next: boolean) => void;
  savedClipCount: number;
  isLiveCamera: boolean;
  onStartPrimaryCamera: (facing: 'environment' | 'user') => void;
  onOpenAllSources: () => void;
  onPickPhoto: (file: File) => void;
  onTrySample: () => void;
  onCloseToCockpit: () => void;
  onOpenDashcam: () => void;
  onShareNotify: (message: string) => void;
}

const HUB_MODES: Array<{
  id: string;
  presetId: FogPresetId;
  label: string;
  icon: typeof Moon;
}> = [
  {id: 'night', presetId: 'night', label: 'Night', icon: Moon},
  {id: 'fog', presetId: 'clear', label: 'Fog', icon: CloudFog},
  {id: 'low-light', presetId: 'edge', label: 'Low Light', icon: Sunrise},
  {id: 'heavy', presetId: 'dense', label: 'Heavy Fog', icon: CloudRain},
];

export function StartCameraHub({
  open,
  dehazeStrength,
  onDehazeChange,
  activePreset,
  onSelectPreset,
  autoCrashGuard,
  onToggleAutoCrashGuard,
  savedClipCount,
  isLiveCamera,
  onStartPrimaryCamera,
  onOpenAllSources,
  onPickPhoto,
  onTrySample,
  onCloseToCockpit,
  onOpenDashcam,
  onShareNotify,
}: StartCameraHubProps) {
  const photoInputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const [splitPct, setSplitPct] = useState(50);
  const [copiedShare, setCopiedShare] = useState(false);

  if (!open) return null;

  const defogPct = Math.round(dehazeStrength * 100);
  const previewImageSrc = activePreset === 'night' || activePreset === 'edge'
    ? DEMO_SCENES.night.src
    : DEMO_SCENES.day.src;

  // Radial ring math linked straight to the user's real De-fog strength
  const ringRadius = 28;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - Math.max(0.05, Math.min(1, dehazeStrength)));

  const updateSplit = (clientX: number) => {
    const el = previewRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = Math.max(12, Math.min(88, ((clientX - rect.left) / rect.width) * 100));
    setSplitPct(pct);
  };

  const handlePhotoSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    onPickPhoto(file);
    e.target.value = '';
  };

  const handleShareApp = async () => {
    const shareUrl =
      typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '';
    const shareData = {
      title: 'ClearBeam Anti-Fog Camera',
      text: 'Real-time anti-fog camera, night vision, and crash-triggered dashcam.',
      url: shareUrl,
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
        return;
      }
    } catch {
      // User dismissed or share unavailable — fall back to clipboard copy
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShare(true);
      onShareNotify('App link copied');
      window.setTimeout(() => setCopiedShare(false), 1800);
    } catch {
      onShareNotify('Copy the address bar link to share');
    }
  };

  // Compute dynamic CSS filter on the Clear half from the De-fog slider
  const clearContrast = (1.02 + dehazeStrength * 0.42).toFixed(2);
  const clearBright = (0.94 + dehazeStrength * 0.14).toFixed(2);
  const clearSat = (0.9 + dehazeStrength * 0.48).toFixed(2);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto text-slate-900 dark:text-white">
      <DynamicFogBackground intensity="high" />

      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        onChange={handlePhotoSelected}
        className="hidden"
      />

      <div className="relative z-10 mx-auto flex min-h-full w-full max-w-md flex-col justify-between px-4 pb-8 pt-6 sm:max-w-lg sm:px-6 sm:pt-8">
        <div className="space-y-4">
          {/* Header matching screenshot */}
          <header className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-sky-300/60 bg-gradient-to-br from-[#0A1F38] to-[#040D1B] shadow-[0_0_24px_rgba(56,189,248,0.4),inset_0_1px_0_rgba(255,255,255,0.28)] ring-2 ring-sky-400/35">
                <img
                  src="/icon.svg"
                  alt="ClearBeam Anti-Fog Camera"
                  className="h-10 w-10 object-contain"
                />
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-3xl font-bold leading-none tracking-tight text-slate-900 dark:text-white">
                  ClearBeam
                </h1>
                <p className="mt-0.5 text-sm font-medium text-sky-700 dark:text-sky-200">
                  Anti-Fog Camera
                </p>
                <p className="text-xs text-slate-600 dark:text-sky-100/65">
                  Clearer view in fog &amp; low light
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onCloseToCockpit}
              aria-label="Open live workspace"
              title="Open Workspace"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/60 bg-white/45 text-slate-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] backdrop-blur-xl transition-colors hover:bg-white/65 dark:border-white/25 dark:bg-white/10 dark:text-white dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] dark:hover:bg-white/20"
            >
              <X className="h-5 w-5" />
            </button>
          </header>

          {/* Hero Interactive FOGGY | CLEAR Split Preview Frame */}
          <div
            ref={previewRef}
            onPointerDown={(e) => {
              draggingRef.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              updateSplit(e.clientX);
            }}
            onPointerMove={(e) => {
              if (draggingRef.current) updateSplit(e.clientX);
            }}
            onPointerUp={() => {
              draggingRef.current = false;
            }}
            onPointerCancel={() => {
              draggingRef.current = false;
            }}
            className="relative h-56 w-full cursor-ew-resize select-none touch-none overflow-hidden rounded-3xl border border-sky-200/50 bg-[#061224] shadow-[0_20px_50px_rgba(3,12,28,0.52),0_0_30px_rgba(56,189,248,0.16),inset_0_1px_0_rgba(255,255,255,0.4)] sm:h-64"
          >
            {/* Left / Full base layer: Foggy simulation */}
            <img
              src={previewImageSrc}
              alt="Foggy road scene preview"
              draggable={false}
              className="pointer-events-none h-full w-full scale-[1.03] object-cover opacity-80 blur-[1.2px] brightness-110 contrast-50 saturate-50"
            />
            {/* Thick drifting fog veil on left side */}
            <div
              className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#B6C8D8]/60 via-[#9BB0C2]/45 to-[#6E869B]/55"
              style={{clipPath: `inset(0 ${100 - splitPct}% 0 0)`}}
            />

            {/* Right layer: Enhanced Clear view responding live to De-fog slider */}
            <div
              className="pointer-events-none absolute inset-0 overflow-hidden"
              style={{clipPath: `inset(0 0 0 ${splitPct}%)`}}
            >
              <img
                src={previewImageSrc}
                alt="Enhanced clear road view"
                draggable={false}
                className="h-full w-full scale-[1.03] object-cover"
                style={{
                  filter: `contrast(${clearContrast}) brightness(${clearBright}) saturate(${clearSat})`,
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-tr from-[#061529]/25 via-transparent to-sky-400/12" />
            </div>

            {/* Subtle corner optical reticle ticks */}
            <span className="pointer-events-none absolute left-3 top-3 h-4 w-4 rounded-tl-md border-l border-t border-white/60" />
            <span className="pointer-events-none absolute right-3 top-3 h-4 w-4 rounded-tr-md border-r border-t border-sky-200/70" />
            <span className="pointer-events-none absolute bottom-3 left-3 h-4 w-4 rounded-bl-md border-b border-l border-white/60" />
            <span className="pointer-events-none absolute bottom-3 right-3 h-4 w-4 rounded-br-md border-b border-r border-sky-200/70" />

            {/* Top left FOGGY label & Top right CLEAR label */}
            <div className="pointer-events-none absolute left-4 top-3.5 flex items-center gap-1.5 rounded-full border border-white/30 bg-slate-900/50 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-white backdrop-blur-md">
              <CloudFog className="h-3.5 w-3.5 text-slate-200" />
              <span>FOGGY</span>
            </div>
            <div className="pointer-events-none absolute right-4 top-3.5 flex items-center gap-1.5 rounded-full border border-sky-200/70 bg-gradient-to-r from-sky-500/80 to-cyan-400/80 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-white shadow-[0_0_16px_rgba(56,189,248,0.5)] backdrop-blur-md">
              <Sparkles className="h-3 w-3" />
              <span>CLEAR</span>
            </div>

            {/* Radial De-fog intensity gauge on right side */}
            <div className="pointer-events-none absolute right-4 top-1/2 flex -translate-y-1/2 flex-col items-center">
              <div className="relative flex h-[74px] w-[74px] items-center justify-center rounded-full border border-sky-200/35 bg-[#06182F]/55 shadow-[0_0_24px_rgba(56,189,248,0.28)] backdrop-blur-md">
                <svg className="h-[72px] w-[72px] -rotate-90" viewBox="0 0 72 72">
                  <circle
                    cx="36"
                    cy="36"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(186,230,253,0.18)"
                    strokeWidth="4"
                  />
                  <circle
                    cx="36"
                    cy="36"
                    r={ringRadius}
                    fill="none"
                    stroke="url(#defogRingGrad)"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    strokeDasharray={ringCirc}
                    strokeDashoffset={ringOffset}
                  />
                  <defs>
                    <linearGradient id="defogRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#E0F2FE" />
                      <stop offset="100%" stopColor="#38BDF8" />
                    </linearGradient>
                  </defs>
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center leading-none text-white">
                  <Droplet className="mb-0.5 h-3 w-3 text-sky-300" />
                  <span className="text-base font-bold tabular-nums">{defogPct}%</span>
                  <span className="mt-0.5 text-[9px] font-medium tracking-wider text-sky-200/90">
                    DE-FOG
                  </span>
                </div>
              </div>
              <span className="mt-1.5 text-[10px] font-medium text-sky-100/85">
                {dehazeStrength >= 0.7 ? 'High clarity' : dehazeStrength >= 0.4 ? 'Balanced' : 'Light boost'}
              </span>
            </div>

            {/* Bottom-left live mode indicator */}
            <div className="pointer-events-none absolute bottom-3.5 left-4 flex items-center gap-1.5 rounded-full border border-white/25 bg-slate-900/50 px-2.5 py-1 text-[10px] font-semibold tracking-wider text-white/95 backdrop-blur-md">
              <span>{isLiveCamera ? 'LIVE' : 'PREVIEW'}</span>
            </div>

            {/* Vertical glowing split divider & draggable chevron knob */}
            <div
              className="pointer-events-none absolute inset-y-0"
              style={{left: `${splitPct}%`}}
            >
              <div className="h-full w-0.5 -translate-x-1/2 bg-gradient-to-b from-sky-200 via-white to-sky-300 shadow-[0_0_12px_rgba(125,211,252,0.9)]" />
              <div className="absolute left-0 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/75 bg-[#0A2547]/70 text-white shadow-[0_0_18px_rgba(125,211,252,0.65)] backdrop-blur-md">
                <ChevronsLeftRight className="h-4 w-4" />
              </div>
            </div>
          </div>

          {/* Glass De-fog Slider Card */}
          <section className="rounded-2xl border border-white/55 bg-white/45 p-4 shadow-[0_10px_30px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,0.75)] backdrop-blur-xl dark:border-sky-200/22 dark:bg-[#0D213B]/55 dark:shadow-[0_14px_36px_rgba(2,10,24,0.45),inset_0_1px_0_rgba(255,255,255,0.18)]">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Wind className="h-4 w-4 text-sky-600 dark:text-sky-300" />
                <span>De-fog</span>
              </div>
              <span className="font-mono text-sm font-bold tabular-nums text-sky-700 dark:text-sky-100">
                {defogPct}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={dehazeStrength}
              onChange={(e) => onDehazeChange(parseFloat(e.target.value))}
              aria-label="De-fog strength"
              className="defog-slider w-full"
              style={{
                background: `linear-gradient(to right, #bae6fd 0%, #38bdf8 ${defogPct}%, rgba(148, 163, 184, 0.28) ${defogPct}%, rgba(148, 163, 184, 0.28) 100%)`,
              }}
            />
            <div className="mt-2 flex items-center justify-between text-xs text-slate-600 dark:text-sky-100/65">
              <span>Less</span>
              <span>More clear</span>
            </div>
          </section>

          {/* 4 Glass Mode Selector Tiles (Night / Fog / Low Light / Heavy Fog) */}
          <div className="grid grid-cols-4 gap-2">
            {HUB_MODES.map((mode) => {
              const Icon = mode.icon;
              const active = activePreset === mode.presetId;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onSelectPreset(mode.presetId)}
                  className={`flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-2xl border px-1.5 py-2.5 text-xs font-semibold transition-all ${
                    active
                      ? 'border-sky-300/90 bg-gradient-to-b from-[#2A85C8]/85 to-[#124B7C]/85 text-white shadow-[0_0_24px_rgba(56,189,248,0.42),inset_0_1px_0_rgba(255,255,255,0.45)] backdrop-blur-xl'
                      : 'border-white/55 bg-white/40 text-slate-800 backdrop-blur-xl hover:bg-white/60 dark:border-sky-200/20 dark:bg-[#0D213B]/50 dark:text-sky-100/85 dark:hover:bg-[#133054]/65'
                  }`}
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  <span className="truncate whitespace-nowrap text-[11px] sm:text-xs">
                    {mode.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Primary luminous Start camera CTA */}
          <button
            type="button"
            onClick={() => onStartPrimaryCamera('environment')}
            className="flex min-h-[58px] w-full items-center justify-center gap-2.5 rounded-2xl border border-white/90 bg-gradient-to-b from-white to-[#DCEEFF] px-6 py-3.5 text-lg font-bold text-[#0A2547] shadow-[0_0_34px_rgba(125,211,252,0.45),0_10px_28px_rgba(3,12,28,0.4),inset_0_1px_0_rgba(255,255,255,1)] transition-all hover:from-white hover:to-[#EBF6FF] active:scale-[0.99]"
          >
            <Camera className="h-5 w-5 shrink-0 stroke-[2.2]" />
            <span>Start camera</span>
          </button>

          {/* Auto-record on crash or jolt Glass Toggle Card */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/55 bg-white/45 px-4 py-3.5 shadow-[0_8px_24px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,0.75)] backdrop-blur-xl dark:border-sky-200/22 dark:bg-[#0D213B]/55 dark:shadow-[0_12px_30px_rgba(2,10,24,0.4),inset_0_1px_0_rgba(255,255,255,0.16)]">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-200/40 bg-sky-500/15 text-sky-700 dark:bg-white/10 dark:text-sky-200">
                <Shield className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                  Auto-record on crash or jolt
                </div>
                <div className="truncate text-xs text-slate-600 dark:text-sky-100/70">
                  Records only on impact. Stays idle otherwise.
                </div>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={autoCrashGuard}
              aria-label="Toggle auto-record on crash or jolt"
              onClick={() => onToggleAutoCrashGuard(!autoCrashGuard)}
              className={`relative h-8 w-14 shrink-0 rounded-full border p-0.5 transition-colors ${
                autoCrashGuard
                  ? 'border-sky-200/80 bg-gradient-to-r from-sky-500 to-cyan-400 shadow-[0_0_16px_rgba(56,189,248,0.55)]'
                  : 'border-slate-300 bg-slate-300/60 dark:border-white/20 dark:bg-white/15'
              }`}
            >
              <span
                className={`block h-6.5 w-6.5 rounded-full bg-white shadow-md transition-transform ${
                  autoCrashGuard ? 'translate-x-6' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Bottom quick links row matching screenshot */}
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 pt-1 text-xs font-medium text-slate-700 dark:text-sky-100/85">
            <button
              type="button"
              onClick={() => onStartPrimaryCamera('user')}
              className="underline decoration-slate-400/50 underline-offset-4 transition-colors hover:text-sky-700 dark:decoration-sky-200/35 dark:hover:text-white"
            >
              Front / Desktop
            </button>
            <button
              type="button"
              onClick={onOpenAllSources}
              className="flex items-center gap-1 underline decoration-slate-400/50 underline-offset-4 transition-colors hover:text-sky-700 dark:decoration-sky-200/35 dark:hover:text-white"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              All car cameras
            </button>
            <button
              type="button"
              onClick={onOpenDashcam}
              className="tabular-nums underline decoration-slate-400/50 underline-offset-4 transition-colors hover:text-sky-700 dark:decoration-sky-200/35 dark:hover:text-white"
            >
              Footage ({savedClipCount})
            </button>
          </div>

          {/* Secondary subtle glass tools row (Photo Enhancer, Try sample, Share) */}
          <div className="grid grid-cols-3 gap-2 pt-2">
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-white/50 bg-white/35 px-2 text-xs font-semibold text-slate-800 backdrop-blur-xl transition-colors hover:bg-white/55 dark:border-sky-200/18 dark:bg-white/[0.06] dark:text-sky-100 dark:hover:bg-white/[0.12]"
            >
              <ImageIcon className="h-3.5 w-3.5 shrink-0" />
              <span>Photo</span>
            </button>
            <button
              type="button"
              onClick={onTrySample}
              className="flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-white/50 bg-white/35 px-2 text-xs font-semibold text-slate-800 backdrop-blur-xl transition-colors hover:bg-white/55 dark:border-sky-200/18 dark:bg-white/[0.06] dark:text-sky-100 dark:hover:bg-white/[0.12]"
            >
              <Play className="h-3.5 w-3.5 shrink-0" />
              <span>Try sample</span>
            </button>
            <button
              type="button"
              onClick={() => void handleShareApp()}
              className="flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-white/50 bg-white/35 px-2 text-xs font-semibold text-slate-800 backdrop-blur-xl transition-colors hover:bg-white/55 dark:border-sky-200/18 dark:bg-white/[0.06] dark:text-sky-100 dark:hover:bg-white/[0.12]"
            >
              {copiedShare ? (
                <>
                  <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5 shrink-0" />
                  <span>Share</span>
                </>
              )}
            </button>
          </div>

          {/* Quiet frosted safety disclaimer */}
          <p className="rounded-xl border border-amber-300/45 bg-amber-100/45 px-3.5 py-2.5 text-center text-[11px] leading-relaxed text-amber-900 backdrop-blur-md dark:border-amber-300/20 dark:bg-amber-400/8 dark:text-amber-100/80">
            <strong className="font-semibold">Safety:</strong> For passengers or stationary use
            only. Not a substitute for direct line-of-sight driving.
          </p>
        </div>
      </div>
    </div>
  );
}
