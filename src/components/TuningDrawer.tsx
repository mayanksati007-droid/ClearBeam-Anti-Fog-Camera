import {
  Camera,
  Columns2,
  FlipHorizontal2,
  Maximize2,
  Moon,
  RotateCcw,
  Sun,
  X,
} from 'lucide-react';
import {
  CockpitLayout,
  FogPresetId,
  GuideMode,
  NightVisionMode,
  OpticalParams,
  ThemeMode,
} from '../types';
import {FOG_PRESETS, NIGHT_VISION_MODES, PRESET_ORDER} from '../constants';

interface TuningDrawerProps {
  open: boolean;
  onClose: () => void;
  layout: CockpitLayout;
  onLayoutChange: (layout: CockpitLayout) => void;
  presetId: FogPresetId;
  onSelectPreset: (id: FogPresetId) => void;
  params: OpticalParams;
  onParamChange: <K extends keyof OpticalParams>(key: K, value: OpticalParams[K]) => void;
  onResetPreset: () => void;
  splitEnabled: boolean;
  onToggleSplit: () => void;
  mirror: boolean;
  onToggleMirror: () => void;
  showGuides: boolean;
  onToggleGuides: () => void;
  guideMode: GuideMode;
  onGuideModeChange: (mode: GuideMode) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  wakeSupported: boolean;
  wakeEnabled: boolean;
  onToggleWake: () => void;
  onSnapshot: () => void;
  onOpenCarSetup: () => void;
}

interface SliderRowProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  displayValue: string;
  onChange: (value: number) => void;
}

function SliderRow({
  label,
  value,
  min = 0,
  max = 1,
  step = 0.01,
  displayValue,
  onChange,
}: SliderRowProps) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-700 dark:text-slate-200">{label}</span>
        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
          {displayValue}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="cockpit-slider w-full"
      />
    </div>
  );
}

export function TuningDrawer({
  open,
  onClose,
  layout,
  onLayoutChange,
  presetId,
  onSelectPreset,
  params,
  onParamChange,
  onResetPreset,
  splitEnabled,
  onToggleSplit,
  mirror,
  onToggleMirror,
  showGuides,
  onToggleGuides,
  guideMode,
  onGuideModeChange,
  theme,
  onToggleTheme,
  wakeSupported,
  wakeEnabled,
  onToggleWake,
  onSnapshot,
  onOpenCarSetup,
}: TuningDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#030A14]/65 backdrop-blur-[3px]"
      onClick={onClose}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col border-l border-white/55 bg-white/82 text-slate-900 shadow-[0_0_60px_rgba(2,10,24,0.5)] backdrop-blur-2xl dark:border-sky-200/22 dark:bg-[#09182C]/84 dark:text-[#F4F6F8]"
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-black/8 px-6 py-4 dark:border-sky-200/15">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-wide">
              Display &amp; Optics
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Real-time GPU dehazing and cockpit layout
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-black/5 dark:text-slate-300 dark:hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Head Unit Display Layout */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Display Layout
            </h3>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-black/[0.04] p-1 dark:bg-white/[0.05]">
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
                  className={`min-h-[44px] whitespace-nowrap rounded-lg border px-2 text-xs font-semibold transition-all ${
                    layout === item.id
                      ? 'border-sky-300/90 bg-gradient-to-b from-[#2A85C8]/90 to-[#124B7C]/90 text-white shadow-[0_0_16px_rgba(56,189,248,0.34),inset_0_1px_0_rgba(255,255,255,0.35)]'
                      : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-sky-100/80 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </section>

          {/* Anti-Fog Presets */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Anti-Fog Mode
              </h3>
              <button
                type="button"
                onClick={onResetPreset}
                className="flex items-center gap-1 text-xs font-medium text-sky-700 hover:underline dark:text-sky-300"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {PRESET_ORDER.map((id) => {
                const preset = FOG_PRESETS[id];
                const active = presetId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectPreset(id)}
                    className={`min-h-[44px] whitespace-nowrap rounded-xl border text-xs font-semibold transition-all ${
                      active
                        ? 'border-sky-300/90 bg-gradient-to-b from-[#2A85C8]/90 to-[#124B7C]/90 text-white shadow-[0_0_16px_rgba(56,189,248,0.34),inset_0_1px_0_rgba(255,255,255,0.35)]'
                        : 'border-black/10 text-slate-600 hover:bg-black/[0.04] dark:border-sky-200/16 dark:text-sky-100/80 dark:hover:bg-white/[0.08]'
                    }`}
                  >
                    {preset.shortLabel}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {FOG_PRESETS[presetId].description}
            </p>
          </section>

          {/* Night Vision Mode */}
          <section className="space-y-2.5 border-t border-black/8 pt-5 dark:border-white/10">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Night Vision
            </h3>
            <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-black/[0.04] p-1 dark:bg-white/[0.05]">
              {NIGHT_VISION_MODES.map((mode) => {
                const active = (params.nightVision ?? 'off') === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() =>
                      onParamChange('nightVision', mode.id as NightVisionMode)
                    }
                    className={`min-h-[44px] whitespace-nowrap rounded-lg border px-2 text-xs font-semibold transition-all ${
                      active
                        ? 'border-sky-300/90 bg-gradient-to-b from-[#2A85C8]/90 to-[#124B7C]/90 text-white shadow-[0_0_16px_rgba(56,189,248,0.34),inset_0_1px_0_rgba(255,255,255,0.35)]'
                        : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-sky-100/80 dark:hover:text-white'
                    }`}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>
            {(params.nightVision ?? 'off') !== 'off' && (
              <div className="pt-1">
                <SliderRow
                  label="Night Vision Gain"
                  value={params.nightVisionGain ?? 0.55}
                  displayValue={`${Math.round((params.nightVisionGain ?? 0.55) * 100)}%`}
                  onChange={(v) => onParamChange('nightVisionGain', v)}
                />
              </div>
            )}
          </section>

          {/* Real-time Shader Sliders */}
          <section className="space-y-4 border-t border-black/8 pt-5 dark:border-white/10">
            <SliderRow
              label="Dehaze Strength"
              value={params.dehaze}
              displayValue={`${Math.round(params.dehaze * 100)}%`}
              onChange={(v) => onParamChange('dehaze', v)}
            />
            <SliderRow
              label="Local Contrast"
              value={params.contrast}
              displayValue={`${Math.round(params.contrast * 100)}%`}
              onChange={(v) => onParamChange('contrast', v)}
            />
            <SliderRow
              label="Night Shadow Lift"
              value={params.shadowLift}
              displayValue={`${Math.round(params.shadowLift * 100)}%`}
              onChange={(v) => onParamChange('shadowLift', v)}
            />
            <SliderRow
              label="Edge Highlight"
              value={params.edgeAssist}
              displayValue={`${Math.round(params.edgeAssist * 100)}%`}
              onChange={(v) => onParamChange('edgeAssist', v)}
            />
            <SliderRow
              label="Glare Control"
              value={params.glareControl}
              displayValue={`${Math.round(params.glareControl * 100)}%`}
              onChange={(v) => onParamChange('glareControl', v)}
            />
            <SliderRow
              label="Color Recovery"
              value={params.saturation}
              displayValue={`${Math.round(params.saturation * 100)}%`}
              onChange={(v) => onParamChange('saturation', v)}
            />
            <SliderRow
              label="Cockpit Brightness"
              value={params.brightness}
              min={0.45}
              max={1.15}
              displayValue={`${Math.round(params.brightness * 100)}%`}
              onChange={(v) => onParamChange('brightness', v)}
            />
          </section>

          {/* Utility Toggles */}
          <section className="space-y-2.5 border-t border-black/8 pt-5 dark:border-white/10">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Driving Aids
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onToggleSplit}
                className={`flex min-h-[48px] items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold transition-all ${
                  splitEnabled
                    ? 'border-sky-300/85 bg-sky-500/18 text-sky-900 dark:border-sky-300/75 dark:bg-sky-400/18 dark:text-sky-100'
                    : 'border-black/10 text-slate-700 hover:bg-black/[0.04] dark:border-sky-200/16 dark:text-sky-100/85 dark:hover:bg-white/[0.08]'
                }`}
              >
                <Columns2 className="h-4 w-4 shrink-0" />
                <span className="truncate">Split Compare</span>
              </button>

              <button
                type="button"
                onClick={onToggleGuides}
                className={`flex min-h-[48px] items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold transition-all ${
                  showGuides
                    ? 'border-sky-300/85 bg-sky-500/18 text-sky-900 dark:border-sky-300/75 dark:bg-sky-400/18 dark:text-sky-100'
                    : 'border-black/10 text-slate-700 hover:bg-black/[0.04] dark:border-sky-200/16 dark:text-sky-100/85 dark:hover:bg-white/[0.08]'
                }`}
              >
                <Maximize2 className="h-4 w-4 shrink-0" />
                <span className="truncate">Lane Guides</span>
              </button>

              <button
                type="button"
                onClick={onToggleMirror}
                className={`flex min-h-[48px] items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold transition-all ${
                  mirror
                    ? 'border-sky-300/85 bg-sky-500/18 text-sky-900 dark:border-sky-300/75 dark:bg-sky-400/18 dark:text-sky-100'
                    : 'border-black/10 text-slate-700 hover:bg-black/[0.04] dark:border-sky-200/16 dark:text-sky-100/85 dark:hover:bg-white/[0.08]'
                }`}
              >
                <FlipHorizontal2 className="h-4 w-4 shrink-0" />
                <span className="truncate">Mirror Feed</span>
              </button>

              <button
                type="button"
                onClick={onToggleTheme}
                className="flex min-h-[48px] items-center gap-2 rounded-xl border border-black/10 px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-black/[0.04] dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.06]"
              >
                {theme === 'dark' ? (
                  <Sun className="h-4 w-4 shrink-0" />
                ) : (
                  <Moon className="h-4 w-4 shrink-0" />
                )}
                <span className="truncate">{theme === 'dark' ? 'Daylight UI' : 'Night UI'}</span>
              </button>
            </div>

            {wakeSupported && (
              <button
                type="button"
                onClick={onToggleWake}
                className={`flex min-h-[48px] w-full items-center justify-between rounded-xl border px-4 text-xs font-semibold transition-all ${
                  wakeEnabled
                    ? 'border-sky-300/85 bg-sky-500/18 text-sky-900 dark:border-sky-300/75 dark:bg-sky-400/18 dark:text-sky-100'
                    : 'border-black/10 text-slate-700 hover:bg-black/[0.04] dark:border-sky-200/16 dark:text-sky-100/85 dark:hover:bg-white/[0.08]'
                }`}
              >
                <span>Keep Screen Awake</span>
                <span>{wakeEnabled ? 'On' : 'Off'}</span>
              </button>
            )}

            <div className="pt-2">
              <div className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                Guideline Style
              </div>
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-black/[0.04] p-1 dark:bg-white/[0.05]">
                {(
                  [
                    {id: 'forward', label: 'Forward'},
                    {id: 'reverse', label: 'Reverse'},
                    {id: 'hitch', label: 'Hitch'},
                  ] as const
                ).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onGuideModeChange(g.id)}
                    className={`min-h-[42px] whitespace-nowrap rounded-lg border px-2 text-xs font-semibold transition-all ${
                      guideMode === g.id
                        ? 'border-sky-300/90 bg-gradient-to-b from-[#2A85C8]/90 to-[#124B7C]/90 text-white shadow-[0_0_16px_rgba(56,189,248,0.34),inset_0_1px_0_rgba(255,255,255,0.35)]'
                        : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-sky-100/80 dark:hover:text-white'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>

        {/* Drawer Footer Actions */}
        <div className="grid grid-cols-2 gap-2.5 border-t border-black/8 px-6 py-4 dark:border-sky-200/15">
          <button
            type="button"
            onClick={onSnapshot}
            className="flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-white/90 bg-gradient-to-b from-white to-[#DCEEFF] px-4 text-sm font-bold text-[#0A2547] shadow-[0_0_24px_rgba(125,211,252,0.4)] transition-all hover:to-[#EBF6FF]"
          >
            <Camera className="h-4 w-4 shrink-0" />
            Save Snapshot
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenCarSetup();
            }}
            className="flex min-h-[48px] items-center justify-center whitespace-nowrap rounded-xl border border-black/12 bg-white/45 px-4 text-sm font-medium text-slate-900 transition-colors hover:bg-white/70 dark:border-sky-200/20 dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.12]"
          >
            Car Setup
          </button>
        </div>
      </aside>
    </div>
  );
}
