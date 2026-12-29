import React, {useRef} from 'react';
import {
  Camera,
  Car,
  Circle,
  CloudFog,
  CloudRain,
  Columns2,
  Eye,
  Film,
  Grid2x2,
  Home,
  Image as ImageIcon,
  Moon,
  Shield,
  SlidersHorizontal,
  Square,
  Sun,
  Sunrise,
  SwitchCamera,
  Video,
  WifiOff,
  Wind,
} from 'lucide-react';
import {
  CarCameraRole,
  CockpitLayout,
  FogPresetId,
  NightVisionMode,
  ThemeMode,
} from '../types';
import {
  CAR_CAMERA_ORDER,
  CAR_CAMERA_SPECS,
  FOG_PRESETS,
  NIGHT_VISION_MODES,
  PRESET_ORDER,
} from '../constants';
import {ImpactSensitivity} from '../hooks/useDashcamRecorder';
import {formatDuration} from '../utils/clipStore';
import {DynamicFogBackground} from './DynamicFogBackground';

interface EasyWorkspaceProps {
  children: React.ReactNode;
  layout: CockpitLayout;
  onLayoutChange: (layout: CockpitLayout) => void;
  activeRole: CarCameraRole;
  onSelectCarRole: (role: CarCameraRole) => void;
  presetId: FogPresetId;
  onSelectPreset: (id: FogPresetId) => void;
  dehazeStrength: number;
  onDehazeChange: (val: number) => void;
  nightVision: NightVisionMode;
  onCycleNightVision: () => void;
  splitEnabled: boolean;
  onToggleSplit: () => void;
  isLiveCamera: boolean;
  isHardwareCamera: boolean;
  onStartCamera: () => void;
  onStopCamera: () => void;
  onFlipCamera: () => void;
  onSnapshot: () => void;
  isRecording: boolean;
  autoCrashActive: boolean;
  elapsedSec: number;
  onStartRecording: () => void;
  onStopRecording: () => void;
  onSaveIncident: () => void;
  gSensorEnabled: boolean;
  onToggleGSensor: () => void;
  sensitivity: ImpactSensitivity;
  onSensitivityChange: (sens: ImpactSensitivity) => void;
  lastPeakG: number | null;
  savedClipCount: number;
  onOpenDashcam: () => void;
  onOpenSources: () => void;
  onOpenTuning: () => void;
  onOpenCarSetup: () => void;
  onOpenStartHub: () => void;
  onPickPhoto: (file: File) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  isOnline: boolean;
  sourceLabel: string;
  fps: number | null;
  toast: string | null;
  impactBanner: string | null;
  canSnapshot: boolean;
}

const EASY_PRESET_LABELS: Record<FogPresetId, string> = {
  standard: 'Normal',
  clear: 'Fog',
  dense: 'Heavy Fog',
  night: 'Night',
  edge: 'Low Light',
};

function getPresetIcon(id: FogPresetId) {
  switch (id) {
    case 'standard':
      return Eye;
    case 'clear':
      return CloudFog;
    case 'dense':
      return CloudRain;
    case 'night':
      return Moon;
    case 'edge':
      return Sunrise;
  }
}

export function EasyWorkspace({
  children,
  layout,
  onLayoutChange,
  activeRole,
  onSelectCarRole,
  presetId,
  onSelectPreset,
  dehazeStrength,
  onDehazeChange,
  nightVision,
  onCycleNightVision,
  splitEnabled,
  onToggleSplit,
  isLiveCamera,
  isHardwareCamera,
  onStartCamera,
  onStopCamera,
  onFlipCamera,
  onSnapshot,
  isRecording,
  autoCrashActive,
  elapsedSec,
  onStartRecording,
  onStopRecording,
  onSaveIncident,
  gSensorEnabled,
  onToggleGSensor,
  sensitivity,
  onSensitivityChange,
  lastPeakG,
  savedClipCount,
  onOpenDashcam,
  onOpenSources,
  onOpenTuning,
  onOpenCarSetup,
  onOpenStartHub,
  onPickPhoto,
  theme,
  onToggleTheme,
  isOnline,
  sourceLabel,
  fps,
  toast,
  impactBanner,
  canSnapshot,
}: EasyWorkspaceProps) {
  const photoInputRef = useRef<HTMLInputElement>(null);
  const nvActive = nightVision !== 'off';
  const nvLabel = NIGHT_VISION_MODES.find((m) => m.id === nightVision)?.label ?? 'Off';
  const defogPct = Math.round(dehazeStrength * 100);

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    onPickPhoto(file);
    e.target.value = '';
  };

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden text-slate-900 dark:text-white">
      <DynamicFogBackground intensity="subtle" />

      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        onChange={handlePhotoSelect}
        className="hidden"
      />

      {/* Frosted Glass Single-Row 3-Zone Header */}
      <header className="relative z-10 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-white/55 bg-white/45 px-4 backdrop-blur-2xl sm:gap-8 sm:px-6 dark:border-sky-200/18 dark:bg-[#08172B]/60">
        <button
          type="button"
          onClick={onOpenStartHub}
          className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-left hover:opacity-85"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-300/50 bg-[#0A1F38] shadow-[0_0_14px_rgba(56,189,248,0.3)]">
            <img src="/icon.svg" alt="ClearBeam" className="h-6 w-6 object-contain" />
          </span>
          <span className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            ClearBeam
          </span>
        </button>

        {/* Glass Layout switcher tabs */}
        <nav
          aria-label="Layout views"
          className="hidden items-center gap-1 rounded-xl border border-white/50 bg-white/40 p-1 backdrop-blur-xl md:flex dark:border-sky-200/18 dark:bg-white/[0.06]"
        >
          {(
            [
              {id: 'easy', label: 'Easy View'},
              {id: 'carplay', label: 'CarPlay'},
              {id: 'android-auto', label: 'Android Auto'},
              {id: 'fullscreen', label: 'Fullscreen'},
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onLayoutChange(item.id)}
              className={`min-h-[38px] whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-all ${
                layout === item.id
                  ? 'bg-gradient-to-b from-[#2A85C8] to-[#124B7C] text-white shadow-[0_0_14px_rgba(56,189,248,0.4)]'
                  : 'text-slate-700 hover:text-slate-950 dark:text-sky-100/80 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Single primary luminous header CTA */}
        <div className="flex shrink-0 items-center gap-2">
          {isLiveCamera ? (
            <button
              type="button"
              onClick={onStopCamera}
              className="flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl border border-sky-300/60 bg-sky-500/20 px-4 text-sm font-semibold text-sky-900 backdrop-blur-md transition-colors hover:bg-sky-500/30 dark:text-sky-100"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              <span>Stop Camera</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartCamera}
              className="flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl border border-white/90 bg-gradient-to-b from-white to-[#DCEEFF] px-4 text-sm font-bold text-[#0A2547] shadow-[0_0_20px_rgba(125,211,252,0.42)] transition-all hover:to-[#EBF6FF]"
            >
              <Video className="h-4 w-4 shrink-0" />
              <span>Start Camera</span>
            </button>
          )}
        </div>
      </header>

      {/* Main scrollable content area */}
      <main className="relative z-10 flex-1 overflow-y-auto">
        <div className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-6 px-4 py-5 sm:px-6 lg:grid-cols-12 lg:items-start lg:gap-7">
          {/* Left / Main Camera Column */}
          <div className="space-y-4 lg:col-span-8">
            {/* Quiet unboxed status line above frame */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700 dark:text-sky-100/85">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {activeRole === 'quad' ? 'All 4 Cameras' : CAR_CAMERA_SPECS[activeRole].label}
                </span>
                <span aria-hidden="true" className="text-slate-400 dark:text-sky-200/40">
                  ·
                </span>
                <span className="truncate">{sourceLabel}</span>
                {fps !== null && activeRole !== 'quad' && (
                  <>
                    <span aria-hidden="true" className="text-slate-400 dark:text-sky-200/40">
                      ·
                    </span>
                    <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-sky-200/75">
                      {fps} fps
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-sky-100/70">
                {isRecording ? (
                  <span className="flex items-center gap-1.5 font-semibold text-red-600 tabular-nums dark:text-red-400">
                    <Circle className="h-2.5 w-2.5 fill-red-500 text-red-500" />
                    {autoCrashActive ? 'Crash Auto-REC' : 'Recording'}{' '}
                    {formatDuration(elapsedSec)}
                  </span>
                ) : (
                  <span>Ready · Not recording</span>
                )}
              </div>
            </div>

            {/* Clean glass-framed live camera viewport */}
            <div className="relative aspect-video w-full overflow-hidden rounded-3xl border border-sky-200/55 bg-[#040B16] shadow-[0_20px_50px_rgba(3,12,28,0.48),0_0_28px_rgba(56,189,248,0.14)] lg:aspect-auto lg:h-[460px] xl:h-[510px]">
              {children}

              {/* Crash / Jolt auto-recording banner */}
              {impactBanner && (
                <div className="pointer-events-none absolute left-1/2 top-4 z-30 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-xl border border-red-300/60 bg-red-600/90 px-4 py-2.5 text-xs font-semibold text-white shadow-xl backdrop-blur-md">
                  <Shield className="h-4 w-4 shrink-0" />
                  <span>{impactBanner}</span>
                </div>
              )}

              {/* Subtle glass toast feedback */}
              {toast && (
                <div className="pointer-events-none absolute bottom-4 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-xl border border-sky-200/35 bg-[#07162A]/85 px-4 py-2 text-xs font-medium text-white shadow-xl backdrop-blur-xl">
                  {toast}
                </div>
              )}

              {!isOnline && (
                <div className="pointer-events-none absolute bottom-4 left-4 z-30 flex items-center gap-2 rounded-xl border border-sky-300/45 bg-[#081A33]/90 px-3 py-1.5 text-xs font-semibold text-sky-100 shadow-lg backdrop-blur-xl">
                  <WifiOff className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                  <span>Offline</span>
                </div>
              )}
            </div>

            {/* Live Luminous Glass De-fog Slider */}
            <div className="rounded-2xl border border-white/55 bg-white/45 px-4 py-3.5 shadow-[0_10px_28px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,0.75)] backdrop-blur-xl dark:border-sky-200/22 dark:bg-[#0D213B]/55 dark:shadow-[0_12px_32px_rgba(2,10,24,0.42),inset_0_1px_0_rgba(255,255,255,0.18)]">
              <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <Wind className="h-4 w-4 text-sky-600 dark:text-sky-300" />
                  <span>De-fog strength</span>
                </span>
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
            </div>

            {/* Easy Primary Glass Action Strip */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {isRecording ? (
                <button
                  type="button"
                  onClick={onStopRecording}
                  className="flex min-h-[52px] items-center justify-center gap-2 whitespace-nowrap rounded-2xl border border-red-400/60 bg-red-600/90 px-4 text-sm font-semibold text-white shadow-sm backdrop-blur-md transition-colors hover:bg-red-500"
                >
                  <Square className="h-4 w-4 shrink-0 fill-current" />
                  <span className="tabular-nums">Stop &amp; Save</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onStartRecording}
                  className="flex min-h-[52px] items-center justify-center gap-2 whitespace-nowrap rounded-2xl border border-white/60 bg-white/48 px-4 text-sm font-semibold text-slate-900 backdrop-blur-xl transition-all hover:bg-white/68 dark:border-sky-200/22 dark:bg-[#0D213B]/55 dark:text-white dark:hover:bg-[#133054]/70"
                >
                  <Circle className="h-3.5 w-3.5 shrink-0 fill-red-500 text-red-500" />
                  <span>Record Video</span>
                </button>
              )}

              <button
                type="button"
                onClick={onCycleNightVision}
                className={`flex min-h-[52px] items-center justify-center gap-2 whitespace-nowrap rounded-2xl border px-4 text-sm font-semibold backdrop-blur-xl transition-all ${
                  nvActive
                    ? 'border-sky-300/90 bg-gradient-to-b from-[#2A85C8]/85 to-[#124B7C]/85 text-white shadow-[0_0_20px_rgba(56,189,248,0.4)]'
                    : 'border-white/60 bg-white/48 text-slate-900 hover:bg-white/68 dark:border-sky-200/22 dark:bg-[#0D213B]/55 dark:text-white dark:hover:bg-[#133054]/70'
                }`}
              >
                <Moon className="h-4 w-4 shrink-0" />
                <span>{nvActive ? nvLabel : 'Night Vision'}</span>
              </button>

              <button
                type="button"
                onClick={onToggleSplit}
                className={`flex min-h-[52px] items-center justify-center gap-2 whitespace-nowrap rounded-2xl border px-4 text-sm font-semibold backdrop-blur-xl transition-all ${
                  splitEnabled
                    ? 'border-sky-300/80 bg-sky-500/25 text-sky-950 dark:text-sky-100'
                    : 'border-white/60 bg-white/48 text-slate-900 hover:bg-white/68 dark:border-sky-200/22 dark:bg-[#0D213B]/55 dark:text-white dark:hover:bg-[#133054]/70'
                }`}
              >
                <Columns2 className="h-4 w-4 shrink-0" />
                <span>Compare</span>
              </button>

              {isHardwareCamera ? (
                <button
                  type="button"
                  onClick={onFlipCamera}
                  className="flex min-h-[52px] items-center justify-center gap-2 whitespace-nowrap rounded-2xl border border-white/60 bg-white/48 px-4 text-sm font-semibold text-slate-900 backdrop-blur-xl transition-all hover:bg-white/68 dark:border-sky-200/22 dark:bg-[#0D213B]/55 dark:text-white dark:hover:bg-[#133054]/70"
                >
                  <SwitchCamera className="h-4 w-4 shrink-0" />
                  <span>Flip Camera</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!canSnapshot}
                  onClick={onSnapshot}
                  className="flex min-h-[52px] items-center justify-center gap-2 whitespace-nowrap rounded-2xl border border-white/60 bg-white/48 px-4 text-sm font-semibold text-slate-900 backdrop-blur-xl transition-all hover:bg-white/68 disabled:opacity-50 dark:border-sky-200/22 dark:bg-[#0D213B]/55 dark:text-white dark:hover:bg-[#133054]/70"
                >
                  <Camera className="h-4 w-4 shrink-0" />
                  <span>Save Photo</span>
                </button>
              )}
            </div>

            {/* Mobile layout switcher row */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:hidden">
              {(
                [
                  {id: 'easy', label: 'Easy View'},
                  {id: 'carplay', label: 'CarPlay'},
                  {id: 'android-auto', label: 'Android Auto'},
                  {id: 'fullscreen', label: 'Fullscreen'},
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onLayoutChange(item.id)}
                  className={`min-h-[42px] shrink-0 whitespace-nowrap rounded-xl border px-3.5 text-xs font-semibold backdrop-blur-xl transition-all ${
                    layout === item.id
                      ? 'border-sky-300/90 bg-gradient-to-b from-[#2A85C8]/85 to-[#124B7C]/85 text-white shadow-[0_0_16px_rgba(56,189,248,0.35)]'
                      : 'border-white/50 bg-white/40 text-slate-800 dark:border-sky-200/20 dark:bg-[#0D213B]/50 dark:text-sky-100'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Right Frosted Glass Controls Column */}
          <aside className="divide-y divide-slate-900/10 rounded-3xl border border-white/55 bg-white/42 shadow-[0_14px_40px_rgba(15,23,42,0.1),inset_0_1px_0_rgba(255,255,255,0.75)] backdrop-blur-2xl dark:divide-sky-200/15 dark:border-sky-200/22 dark:bg-[#0A1B31]/58 dark:shadow-[0_18px_48px_rgba(2,10,24,0.48),inset_0_1px_0_rgba(255,255,255,0.18)] lg:col-span-4">
            {/* 1. Accident & Jolt Auto-Record */}
            <section className="space-y-3 p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Crash &amp; Jolt Auto-Record
                </h2>
                {lastPeakG !== null && (
                  <span className="font-mono text-xs tabular-nums text-sky-700 dark:text-sky-200/80">
                    Peak {lastPeakG.toFixed(1)}G
                  </span>
                )}
              </div>

              <p className="text-xs leading-relaxed text-slate-700 dark:text-sky-100/75">
                Records only on impact or when you press Record. Stays idle otherwise.
              </p>

              <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/50 bg-white/40 px-3.5 py-2.5 dark:border-sky-200/18 dark:bg-white/[0.06]">
                <span className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                  <Shield className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-300" />
                  <span>{gSensorEnabled ? 'Crash Guard Armed' : 'Crash Guard Off'}</span>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={gSensorEnabled}
                  aria-label="Toggle Crash Guard"
                  onClick={onToggleGSensor}
                  className={`relative h-7 w-12 shrink-0 rounded-full border p-0.5 transition-colors ${
                    gSensorEnabled
                      ? 'border-sky-200/80 bg-gradient-to-r from-sky-500 to-cyan-400 shadow-[0_0_12px_rgba(56,189,248,0.5)]'
                      : 'border-slate-300 bg-slate-300/60 dark:border-white/20 dark:bg-white/15'
                  }`}
                >
                  <span
                    className={`block h-5.5 w-5.5 rounded-full bg-white shadow transition-transform ${
                      gSensorEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/40 bg-white/35 p-1 dark:border-sky-200/15 dark:bg-white/[0.05]">
                {(['low', 'medium', 'high'] as const).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => onSensitivityChange(level)}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold capitalize transition-colors ${
                      sensitivity === level
                        ? 'bg-gradient-to-b from-[#2A85C8] to-[#124B7C] text-white shadow-sm'
                        : 'text-slate-700 hover:text-slate-950 dark:text-sky-100/75 dark:hover:text-white'
                    }`}
                  >
                    {level}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onSaveIncident}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-red-400/50 bg-red-600/85 px-3 text-xs font-semibold text-white transition-colors hover:bg-red-500"
                >
                  <Shield className="h-3.5 w-3.5 shrink-0" />
                  <span>Save Event</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenDashcam}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-white/55 bg-white/45 px-3 text-xs font-semibold text-slate-900 tabular-nums transition-colors hover:bg-white/65 dark:border-sky-200/20 dark:bg-white/[0.08] dark:text-white dark:hover:bg-white/[0.14]"
                >
                  <Film className="h-3.5 w-3.5 shrink-0" />
                  <span>Clips ({savedClipCount})</span>
                </button>
              </div>
            </section>

            {/* 2. Fog Clarity Modes */}
            <section className="space-y-3 p-5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Fog Modes</h2>
              <div className="grid grid-cols-2 gap-2">
                {PRESET_ORDER.map((id) => {
                  const Icon = getPresetIcon(id);
                  const active = presetId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectPreset(id)}
                      title={FOG_PRESETS[id].description}
                      className={`flex min-h-[46px] items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-all ${
                        active
                          ? 'border-sky-300/90 bg-gradient-to-b from-[#2A85C8]/85 to-[#124B7C]/85 text-white shadow-[0_0_20px_rgba(56,189,248,0.38),inset_0_1px_0_rgba(255,255,255,0.4)]'
                          : 'border-white/50 bg-white/35 text-slate-800 hover:bg-white/55 dark:border-sky-200/18 dark:bg-white/[0.06] dark:text-sky-100/85 dark:hover:bg-white/[0.12]'
                      } ${id === 'standard' ? 'col-span-2 justify-center' : ''}`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{EASY_PRESET_LABELS[id]}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 3. Car Camera Angles */}
            <section className="space-y-3 p-5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Camera View</h2>
              <div className="grid grid-cols-4 gap-1.5">
                {CAR_CAMERA_ORDER.map((role) => {
                  const active = activeRole === role;
                  const isQuad = role === 'quad';
                  const label = isQuad ? 'All 4' : CAR_CAMERA_SPECS[role].shortLabel;
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() => onSelectCarRole(role)}
                      className={`flex min-h-[44px] items-center justify-center gap-1 whitespace-nowrap rounded-xl border px-2 text-xs font-semibold transition-all ${
                        active
                          ? role === 'rear'
                            ? 'border-red-300/80 bg-red-600/85 text-white shadow-sm'
                            : 'border-sky-300/90 bg-gradient-to-b from-[#2A85C8]/85 to-[#124B7C]/85 text-white shadow-[0_0_16px_rgba(56,189,248,0.35)]'
                          : 'border-white/45 bg-white/35 text-slate-800 hover:bg-white/55 dark:border-sky-200/18 dark:bg-white/[0.06] dark:text-sky-100/85 dark:hover:bg-white/[0.12]'
                      }`}
                    >
                      {isQuad && <Grid2x2 className="h-3.5 w-3.5 shrink-0" />}
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 4. Quick Utilities */}
            <section className="space-y-2.5 p-5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">More Tools</h2>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-white/50 bg-white/35 px-3 text-xs font-semibold text-slate-800 hover:bg-white/55 dark:border-sky-200/18 dark:bg-white/[0.06] dark:text-sky-100 dark:hover:bg-white/[0.12]"
                >
                  <ImageIcon className="h-4 w-4 shrink-0" />
                  <span>Enhance Photo</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenSources}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-white/50 bg-white/35 px-3 text-xs font-semibold text-slate-800 hover:bg-white/55 dark:border-sky-200/18 dark:bg-white/[0.06] dark:text-sky-100 dark:hover:bg-white/[0.12]"
                >
                  <Video className="h-4 w-4 shrink-0" />
                  <span>All Sources</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenTuning}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-white/50 bg-white/35 px-3 text-xs font-semibold text-slate-800 hover:bg-white/55 dark:border-sky-200/18 dark:bg-white/[0.06] dark:text-sky-100 dark:hover:bg-white/[0.12]"
                >
                  <SlidersHorizontal className="h-4 w-4 shrink-0" />
                  <span>Fine-Tune</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenCarSetup}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-white/50 bg-white/35 px-3 text-xs font-semibold text-slate-800 hover:bg-white/55 dark:border-sky-200/18 dark:bg-white/[0.06] dark:text-sky-100 dark:hover:bg-white/[0.12]"
                >
                  <Car className="h-4 w-4 shrink-0" />
                  <span>Car Links</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenStartHub}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-white/50 bg-white/35 px-3 text-xs font-semibold text-slate-800 hover:bg-white/55 dark:border-sky-200/18 dark:bg-white/[0.06] dark:text-sky-100 dark:hover:bg-white/[0.12]"
                >
                  <Home className="h-4 w-4 shrink-0" />
                  <span>Start Screen</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-white/50 bg-white/35 px-3 text-xs font-semibold text-slate-800 hover:bg-white/55 dark:border-sky-200/18 dark:bg-white/[0.06] dark:text-sky-100 dark:hover:bg-white/[0.12]"
                >
                  {theme === 'dark' ? (
                    <Sun className="h-4 w-4 shrink-0" />
                  ) : (
                    <Moon className="h-4 w-4 shrink-0" />
                  )}
                  <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
                </button>
              </div>
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}
