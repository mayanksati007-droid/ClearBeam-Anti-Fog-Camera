import {useCallback, useEffect, useRef, useState} from 'react';
import {
  Camera,
  Car,
  Circle,
  Columns2,
  Eye,
  Grid2x2,
  Maximize2,
  Minimize2,
  Moon,
  ScanLine,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sun,
  SwitchCamera,
  Video,
  WifiOff,
  Zap,
} from 'lucide-react';
import {
  CameraSourceState,
  CarCameraRole,
  CockpitLayout,
  FogPresetId,
  GuideMode,
  NightVisionMode,
  OpticalParams,
  ThemeMode,
} from './types';
import {
  CAR_CAMERA_ORDER,
  CAR_CAMERA_SPECS,
  DEMO_SCENES,
  FOG_PRESETS,
  NIGHT_VISION_MODES,
  PRESET_ORDER,
  STORAGE_KEYS,
} from './constants';
import {AntiFogCanvas, AntiFogCanvasHandle} from './components/AntiFogCanvas';
import {QuadCameraGrid} from './components/QuadCameraGrid';
import {SourceModal} from './components/SourceModal';
import {TuningDrawer} from './components/TuningDrawer';
import {CarSetupModal} from './components/CarSetupModal';
import {DashcamModal} from './components/DashcamModal';
import {useClock} from './hooks/useClock';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {useWakeLock} from './hooks/useWakeLock';
import {useDashcamRecorder} from './hooks/useDashcamRecorder';
import {formatDuration} from './utils/clipStore';

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getPresetIcon(id: FogPresetId) {
  switch (id) {
    case 'standard':
      return Eye;
    case 'clear':
      return Sun;
    case 'dense':
      return Zap;
    case 'night':
      return Moon;
    case 'edge':
      return ScanLine;
  }
}

const NV_CYCLE: NightVisionMode[] = ['off', 'ir-mono', 'emerald', 'thermal'];

export default function App() {
  const canvasHandleRef = useRef<AntiFogCanvasHandle>(null);
  const clock = useClock();
  const isOnline = useOnlineStatus();
  const wakeLock = useWakeLock(true);

  const [layout, setLayout] = useState<CockpitLayout>(() =>
    readStorage<CockpitLayout>(STORAGE_KEYS.layout, 'carplay')
  );
  const [presetId, setPresetId] = useState<FogPresetId>(() =>
    readStorage<FogPresetId>(STORAGE_KEYS.preset, 'clear')
  );
  const [params, setParams] = useState<OpticalParams>(() => {
    const stored = readStorage<Partial<OpticalParams>>(STORAGE_KEYS.params, {});
    return {
      ...FOG_PRESETS.clear.params,
      ...stored,
      nightVision: stored.nightVision ?? 'off',
      nightVisionGain: stored.nightVisionGain ?? 0.55,
    };
  });
  const [theme, setTheme] = useState<ThemeMode>(() =>
    readStorage<ThemeMode>(STORAGE_KEYS.theme, 'dark')
  );
  const [splitEnabled, setSplitEnabled] = useState<boolean>(() =>
    readStorage<boolean>(STORAGE_KEYS.splitEnabled, true)
  );
  const [splitPos, setSplitPos] = useState<number>(() =>
    readStorage<number>(STORAGE_KEYS.splitPos, 0.44)
  );
  const [showGuides, setShowGuides] = useState<boolean>(() =>
    readStorage<boolean>(STORAGE_KEYS.guides, false)
  );
  const [guideMode, setGuideMode] = useState<GuideMode>(() =>
    readStorage<GuideMode>(STORAGE_KEYS.guideMode, 'forward')
  );
  const [mirror, setMirror] = useState<boolean>(() =>
    readStorage<boolean>(STORAGE_KEYS.mirror, false)
  );
  const [savedCustomUrl, setSavedCustomUrl] = useState<string>(() => {
    const stored = readStorage<string>(STORAGE_KEYS.customUrl, '');
    return stored && stored.includes('muse.ai') ? '' : stored;
  });
  const [activeRole, setActiveRole] = useState<CarCameraRole>(() =>
    readStorage<CarCameraRole>(STORAGE_KEYS.activeRole, 'front')
  );
  const [zoom, setZoom] = useState(1.0);
  const [panY, setPanY] = useState(0.0);

  const [source, setSource] = useState<CameraSourceState>({
    type: 'demo-day',
    label: DEMO_SCENES.day.label,
  });

  const [slotSources, setSlotSources] = useState<
    Partial<Record<Exclude<CarCameraRole, 'quad'>, CameraSourceState>>
  >({});

  const [sourceModalOpen, setSourceModalOpen] = useState(false);
  const [tuningOpen, setTuningOpen] = useState(false);
  const [carSetupOpen, setCarSetupOpen] = useState(false);
  const [dashcamOpen, setDashcamOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fps, setFps] = useState<number | null>(null);
  const [hudVisible, setHudVisible] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const hideTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Sync Tailwind dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#090B0E' : '#F4F5F7');
    }
  }, [theme]);

  // Persist preferences
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.layout, JSON.stringify(layout));
      window.localStorage.setItem(STORAGE_KEYS.preset, JSON.stringify(presetId));
      window.localStorage.setItem(STORAGE_KEYS.params, JSON.stringify(params));
      window.localStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(theme));
      window.localStorage.setItem(STORAGE_KEYS.splitEnabled, JSON.stringify(splitEnabled));
      window.localStorage.setItem(STORAGE_KEYS.splitPos, JSON.stringify(splitPos));
      window.localStorage.setItem(STORAGE_KEYS.guides, JSON.stringify(showGuides));
      window.localStorage.setItem(STORAGE_KEYS.guideMode, JSON.stringify(guideMode));
      window.localStorage.setItem(STORAGE_KEYS.mirror, JSON.stringify(mirror));
      window.localStorage.setItem(STORAGE_KEYS.customUrl, JSON.stringify(savedCustomUrl));
      window.localStorage.setItem(STORAGE_KEYS.activeRole, JSON.stringify(activeRole));
    } catch {
      // Ignore quota errors
    }
  }, [
    layout,
    presetId,
    params,
    theme,
    splitEnabled,
    splitPos,
    showGuides,
    guideMode,
    mirror,
    savedCustomUrl,
    activeRole,
  ]);

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const bumpHud = useCallback(() => {
    setHudVisible(true);
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (layout === 'fullscreen') {
      hideTimerRef.current = window.setTimeout(() => {
        setHudVisible(false);
      }, 4200);
    }
  }, [layout]);

  useEffect(() => {
    bumpHud();
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [layout, bumpHud]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  // Apply direct launch query parameters (?layout=carplay|android-auto|fullscreen&cam=rear&source=camera&nv=ir-mono)
  const deepLinkAppliedRef = useRef(false);
  useEffect(() => {
    if (deepLinkAppliedRef.current || typeof window === 'undefined') return;
    deepLinkAppliedRef.current = true;
    const qs = new URLSearchParams(window.location.search);

    const layoutParam = qs.get('layout');
    if (layoutParam === 'carplay' || layoutParam === 'android-auto' || layoutParam === 'fullscreen') {
      setLayout(layoutParam);
    }

    const presetParam = qs.get('preset');
    if (presetParam && presetParam in FOG_PRESETS) {
      const pId = presetParam as FogPresetId;
      setPresetId(pId);
      setParams({...FOG_PRESETS[pId].params});
    }

    const nvParam = qs.get('nv');
    if (nvParam === 'off' || nvParam === 'ir-mono' || nvParam === 'emerald' || nvParam === 'thermal') {
      setParams((prev) => ({
        ...prev,
        nightVision: nvParam,
        nightVisionGain: nvParam === 'off' ? prev.nightVisionGain : 0.65,
      }));
    }

    const camParam = qs.get('cam');
    if (camParam && (camParam === 'quad' || camParam in CAR_CAMERA_SPECS)) {
      const role = camParam as CarCameraRole;
      setActiveRole(role);
      if (role !== 'quad') {
        const spec = CAR_CAMERA_SPECS[role];
        setMirror(spec.defaultMirror);
        setZoom(spec.defaultZoom);
        setPanY(spec.defaultPanY);
        setGuideMode(spec.defaultGuideMode === 'none' ? 'forward' : spec.defaultGuideMode);
        setShowGuides(spec.defaultGuideMode !== 'none');
        if (role === 'rear') setSplitEnabled(false);
        setSource({type: spec.defaultDemo, label: spec.label});
      }
    }

    const sourceParam = qs.get('source');
    if (sourceParam === 'camera') {
      const facing = qs.get('facing') === 'user' ? 'user' : 'environment';
      setSource({
        type: 'camera',
        label: facing === 'user' ? 'Desktop / Front Camera' : 'Mobile Rear Camera',
        facingMode: facing,
        cameraKind: facing === 'user' ? 'desktop' : 'mobile-rear',
      });
    }
  }, []);

  const getActiveCanvasStream = useCallback(
    () => canvasHandleRef.current?.getStream() ?? null,
    []
  );

  const dashcam = useDashcamRecorder({
    getStream: getActiveCanvasStream,
    cameraLabel: activeRole === 'quad' ? 'All 4 Cameras' : CAR_CAMERA_SPECS[activeRole].label,
    modeLabel:
      (params.nightVision ?? 'off') !== 'off'
        ? `${FOG_PRESETS[presetId].shortLabel} · NV ${
            NIGHT_VISION_MODES.find((m) => m.id === params.nightVision)?.shortLabel ?? ''
          }`
        : FOG_PRESETS[presetId].shortLabel,
    onNotify: showToast,
  });

  const handleSelectCarRole = useCallback(
    (role: CarCameraRole) => {
      setActiveRole(role);
      if (role === 'quad') {
        showToast('All 4 car cameras');
        return;
      }
      const spec = CAR_CAMERA_SPECS[role];
      setMirror(spec.defaultMirror);
      setZoom(spec.defaultZoom);
      setPanY(spec.defaultPanY);
      setGuideMode(spec.defaultGuideMode === 'none' ? 'forward' : spec.defaultGuideMode);
      setShowGuides(spec.defaultGuideMode !== 'none');

      // Keep user's assigned hardware/stream source for this slot, or switch cleanly to the role's camera/demo
      const bound = slotSources[role];
      if (bound) {
        setSource(bound);
      } else {
        setSource((prev) => {
          // If the user is actively viewing a live camera, clear any stale deviceId so facingMode actually switches Front <-> Back!
          if (prev.type === 'camera') {
            return {
              type: 'camera',
              label: spec.label,
              facingMode: spec.defaultFacingMode,
              cameraKind: spec.defaultFacingMode === 'user' ? 'mobile-front' : 'mobile-rear',
            };
          }
          if (prev.type === 'screen' || prev.type === 'file') {
            return prev;
          }
          return {
            type: spec.defaultDemo,
            label: spec.label,
          };
        });
      }

      if (role === 'rear') {
        setSplitEnabled(false);
      }
      showToast(spec.label);
    },
    [slotSources, showToast]
  );

  const handleFlipCamera = useCallback(() => {
    setSource((prev) => {
      const nextFacing = prev.facingMode === 'environment' ? 'user' : 'environment';
      const nextLabel = nextFacing === 'environment' ? 'Back / Rear Camera' : 'Front Camera';
      showToast(`Switching to ${nextLabel}`);
      return {
        type: 'camera',
        label: nextLabel,
        facingMode: nextFacing,
        cameraKind: nextFacing === 'environment' ? 'mobile-rear' : 'mobile-front',
      };
    });
  }, [showToast]);

  const handleSelectSource = useCallback(
    (next: CameraSourceState) => {
      setSource(next);
      if (activeRole === 'quad') {
        setActiveRole('front');
      } else {
        setSlotSources((prev) => ({...prev, [activeRole]: next}));
      }
      showToast(`Switched to ${next.label}`);
    },
    [activeRole, showToast]
  );

  const handleSelectPreset = useCallback((id: FogPresetId) => {
    setPresetId(id);
    setParams({...FOG_PRESETS[id].params});
  }, []);

  const handleParamChange = useCallback(
    <K extends keyof OpticalParams>(key: K, value: OpticalParams[K]) => {
      setParams((prev) => ({...prev, [key]: value}));
    },
    []
  );

  const handleCycleNightVision = useCallback(() => {
    setParams((prev) => {
      const idx = NV_CYCLE.indexOf(prev.nightVision ?? 'off');
      const next = NV_CYCLE[(idx + 1) % NV_CYCLE.length];
      const meta = NIGHT_VISION_MODES.find((m) => m.id === next);
      showToast(next === 'off' ? 'Night Vision off' : `Night Vision · ${meta?.label}`);
      return {
        ...prev,
        nightVision: next,
        nightVisionGain: next === 'off' ? prev.nightVisionGain : Math.max(prev.nightVisionGain, 0.62),
      };
    });
  }, [showToast]);

  const handleResetPreset = useCallback(() => {
    setParams({...FOG_PRESETS[presetId].params});
    showToast(`Reset to ${FOG_PRESETS[presetId].label}`);
  }, [presetId, showToast]);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      setLayout((prev) => (prev === 'fullscreen' ? 'carplay' : 'fullscreen'));
    }
  }, []);

  const handleSnapshot = useCallback(() => {
    if (source.type === 'embed' || activeRole === 'quad') {
      showToast('Expand a single camera view to save a snapshot');
      return;
    }
    const dataUrl = canvasHandleRef.current?.captureSnapshot();
    if (!dataUrl) {
      showToast('Unable to capture frame');
      return;
    }
    const link = document.createElement('a');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    link.download = `clearbeam-${activeRole}-${stamp}.png`;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    link.remove();
    showToast('Snapshot saved');
  }, [source.type, activeRole, showToast]);

  const handleStopCamera = useCallback(() => {
    if (activeRole === 'quad') {
      setActiveRole('front');
      setSource({type: 'demo-day', label: DEMO_SCENES.day.label});
      setMirror(false);
      setZoom(1.0);
      setPanY(0.0);
      setShowGuides(false);
      showToast('Camera stopped');
      return;
    }
    const spec = CAR_CAMERA_SPECS[activeRole];
    setSource({type: spec.defaultDemo, label: spec.label});
    setSlotSources((prev) => {
      const copy = {...prev};
      delete copy[activeRole];
      return copy;
    });
    showToast('Camera stopped');
  }, [activeRole, showToast]);

  const handleSwitchToDemo = useCallback(() => {
    const spec = activeRole === 'quad' ? CAR_CAMERA_SPECS.front : CAR_CAMERA_SPECS[activeRole];
    setSource({
      type: spec.defaultDemo,
      label: spec.label,
    });
  }, [activeRole]);

  const isLiveCamera = source.type === 'camera' || source.type === 'screen';
  const nvActive = (params.nightVision ?? 'off') !== 'off';
  const nvLabel =
    NIGHT_VISION_MODES.find((m) => m.id === (params.nightVision ?? 'off'))?.shortLabel ?? 'NV';

  const sourceStatusText =
    activeRole === 'quad'
      ? '360° Quad View'
      : source.type === 'camera'
        ? source.label
        : source.type === 'screen'
          ? 'Screen / Capture Feed'
          : source.type === 'demo-rear'
            ? 'Back Camera · Dusk Fog'
            : source.type === 'demo-side'
              ? 'Blind-Spot · Foggy Lane'
              : source.type === 'demo-night'
                ? 'Front · Night Fog'
                : source.type === 'demo-day'
                  ? 'Front · Morning Fog'
                  : source.type === 'file'
                    ? source.fileName || 'Local Clip'
                    : source.type === 'embed'
                      ? 'Embedded Link'
                      : 'Remote Stream';

  // Camera Viewport shared across CarPlay, Android Auto, and Fullscreen layouts
  const cameraViewport = (
    <div className="relative h-full min-h-0 flex-1 overflow-hidden">
      {activeRole === 'quad' ? (
        <QuadCameraGrid
          params={params}
          slotSources={slotSources}
          onExpandRole={(role) => handleSelectCarRole(role)}
          roundedFrame={layout === 'carplay'}
        />
      ) : (
        <AntiFogCanvas
          ref={canvasHandleRef}
          source={source}
          params={params}
          splitEnabled={splitEnabled && source.type !== 'embed'}
          splitPos={splitPos}
          onSplitPosChange={setSplitPos}
          mirror={mirror}
          showGuides={showGuides}
          guideMode={guideMode}
          zoom={zoom}
          panY={panY}
          onSwitchToDemo={handleSwitchToDemo}
          onOpenSources={() => setSourceModalOpen(true)}
          onFpsUpdate={setFps}
          onCanvasTap={bumpHud}
          roundedFrame={layout === 'carplay'}
        />
      )}

      {/* Top Scrim Metadata & Utility Actions */}
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-3 bg-gradient-to-b from-black/75 via-black/35 to-transparent px-4 pb-8 pt-3.5 transition-opacity duration-200 sm:px-5 ${
          layout === 'fullscreen' && !hudVisible ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <span className="truncate font-display text-lg tracking-wide">ClearBeam</span>
            <span aria-hidden="true" className="text-white/40">
              ·
            </span>
            <span className="truncate text-xs font-medium text-white/90">
              {activeRole === 'quad' ? 'All 4 Cameras' : CAR_CAMERA_SPECS[activeRole].label}
            </span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-white/75 tabular-nums">
            <span className="truncate">{sourceStatusText}</span>
            {nvActive && (
              <>
                <span aria-hidden="true" className="text-white/40">
                  ·
                </span>
                <span className="font-medium text-emerald-300">
                  Night Vision ({nvLabel})
                </span>
              </>
            )}
            {fps !== null && source.type !== 'embed' && activeRole !== 'quad' && (
              <>
                <span aria-hidden="true" className="text-white/40">
                  ·
                </span>
                <span className="font-mono">{fps} fps</span>
              </>
            )}
            {wakeLock.active && (
              <>
                <span aria-hidden="true" className="text-white/40">
                  ·
                </span>
                <span>Screen Awake</span>
              </>
            )}
          </div>
        </div>

        <div className="pointer-events-auto flex shrink-0 items-center gap-2">
          {/* Quick Dashcam / Incident Recorder */}
          {dashcam.isRecording && (
            <button
              type="button"
              onClick={() => void dashcam.saveIncidentNow('incident')}
              title="Lock & Save Rolling Incident Video"
              className="flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-xl bg-red-600 px-3 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-red-500"
            >
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Save Event</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setDashcamOpen(true)}
            title="Dashcam & Accident Recorder"
            className={`flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-semibold backdrop-blur-sm transition-colors ${
              dashcam.isRecording
                ? 'border-red-400/70 bg-red-950/75 text-red-200 hover:bg-red-900/80'
                : 'border-white/20 bg-black/45 text-white hover:bg-black/65'
            }`}
          >
            <Circle
              className={`h-3 w-3 shrink-0 ${
                dashcam.isRecording ? 'fill-red-500 text-red-500' : 'text-white/80'
              }`}
            />
            <span className="tabular-nums">
              {dashcam.isRecording ? `REC ${formatDuration(dashcam.elapsedSec)}` : 'Dashcam'}
            </span>
          </button>

          {/* Quick Night Vision Toggle */}
          <button
            type="button"
            onClick={handleCycleNightVision}
            title="Cycle Night Vision (Off / IR / Phosphor / Thermal)"
            className={`flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-semibold backdrop-blur-sm transition-colors ${
              nvActive
                ? 'border-emerald-400/70 bg-emerald-500/85 text-slate-950'
                : 'border-white/20 bg-black/45 text-white hover:bg-black/65'
            }`}
          >
            <Moon className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden md:inline">
              {nvActive ? `NV: ${nvLabel}` : 'Night Vision'}
            </span>
          </button>

          {/* Quick Front <-> Back Camera Flip when live camera is running */}
          {source.type === 'camera' && (
            <button
              type="button"
              onClick={handleFlipCamera}
              aria-label="Flip between front and back camera"
              title="Switch Front / Back Camera"
              className="flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/20 bg-black/45 px-3 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-black/65"
            >
              <SwitchCamera className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Flip</span>
            </button>
          )}

          {/* Primary Start / Stop Camera Action */}
          {isLiveCamera ? (
            <button
              type="button"
              onClick={handleStopCamera}
              className="flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-400/50 bg-black/55 px-3.5 text-xs font-semibold text-amber-300 backdrop-blur-sm transition-colors hover:bg-black/75"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSourceModalOpen(true)}
              className="flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-xl bg-amber-500 px-3.5 text-xs font-semibold text-slate-950 shadow-sm transition-colors hover:bg-amber-400"
            >
              <Video className="h-4 w-4 shrink-0" />
              <span>Start Camera</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setCarSetupOpen(true)}
            aria-label="In-car setup guide"
            title="CarPlay & Android Auto Setup"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 bg-black/45 text-white backdrop-blur-sm transition-colors hover:bg-black/65"
          >
            <Car className="h-4 w-4" />
          </button>

          {source.type !== 'embed' && activeRole !== 'quad' && (
            <button
              type="button"
              onClick={handleSnapshot}
              aria-label="Save snapshot"
              title="Save Snapshot"
              className="hidden h-11 w-11 items-center justify-center rounded-xl border border-white/20 bg-black/45 text-white backdrop-blur-sm transition-colors hover:bg-black/65 sm:flex"
            >
              <Camera className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 bg-black/45 text-white backdrop-blur-sm transition-colors hover:bg-black/65"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Quick Car Camera Position Selector Bar */}
      {layout !== 'fullscreen' && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex justify-center bg-gradient-to-t from-black/75 via-black/30 to-transparent px-3 pb-3 pt-8">
          <div className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl border border-white/15 bg-[#090B0E]/80 p-1 backdrop-blur-md">
            {CAR_CAMERA_ORDER.map((role) => {
              const active = activeRole === role;
              const isQuad = role === 'quad';
              const label = isQuad ? 'All 4' : CAR_CAMERA_SPECS[role].shortLabel;
              return (
                <button
                  key={role}
                  type="button"
                  onClick={() => handleSelectCarRole(role)}
                  className={`flex min-h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                    active
                      ? role === 'rear'
                        ? 'bg-red-500 text-white shadow-sm'
                        : 'bg-amber-500 text-slate-950 shadow-sm'
                      : 'text-white/85 hover:bg-white/15'
                  }`}
                >
                  {isQuad && <Grid2x2 className="h-3.5 w-3.5 shrink-0" />}
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Fullscreen Floating Controls */}
      {layout === 'fullscreen' && (
        <div
          className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col items-center gap-2 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-4 pb-5 pt-10 transition-opacity duration-200 ${
            hudVisible ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <div className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl border border-white/15 bg-black/70 p-1.5 backdrop-blur-md">
            {CAR_CAMERA_ORDER.map((role) => {
              const active = activeRole === role;
              return (
                <button
                  key={role}
                  type="button"
                  onClick={() => handleSelectCarRole(role)}
                  className={`min-h-[42px] shrink-0 whitespace-nowrap rounded-xl px-3 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-white/85 hover:bg-white/10'
                  }`}
                >
                  {role === 'quad' ? 'All 4' : CAR_CAMERA_SPECS[role].shortLabel}
                </button>
              );
            })}
            <div className="mx-1 h-6 w-px shrink-0 bg-white/15" />
            <button
              type="button"
              onClick={() => setSourceModalOpen(true)}
              aria-label="Camera source"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white/90 hover:bg-white/10"
            >
              <Video className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setTuningOpen(true)}
              aria-label="Display and optics settings"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white/90 hover:bg-white/10"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* G-Sensor Impact Alert Banner */}
      {dashcam.impactBanner && (
        <div className="pointer-events-none absolute left-1/2 top-20 z-40 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-xl bg-red-600 px-4 py-2.5 text-xs font-semibold text-white shadow-2xl">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{dashcam.impactBanner}</span>
        </div>
      )}

      {/* Subtle Toast feedback positioned above the camera angle bar */}
      {toast && (
        <div
          className={`pointer-events-none absolute left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-xl border border-white/15 bg-[#090B0E]/92 px-4 py-2.5 text-xs font-medium text-white shadow-xl backdrop-blur-md ${
            layout === 'fullscreen' ? 'bottom-20' : 'bottom-[74px]'
          }`}
        >
          {toast}
        </div>
      )}

      {/* Real offline connectivity warning */}
      {!isOnline && (
        <div className="pointer-events-none absolute bottom-20 left-4 z-40 flex items-center gap-2 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-lg">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>Offline · Using cached app &amp; local camera</span>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#ECEEF2] text-[#11151B] dark:bg-[#090B0E] dark:text-[#F4F6F8]">
      {layout === 'carplay' ? (
        <div className="flex h-full w-full flex-col-reverse gap-2.5 p-2.5 pb-safe pl-safe pr-safe pt-safe sm:flex-row sm:gap-3 sm:p-3">
          <nav
            aria-label="CarPlay dock"
            className="flex shrink-0 items-center justify-between gap-2 rounded-2xl border border-black/8 bg-white/90 px-3 py-2 shadow-sm backdrop-blur-md sm:w-[92px] sm:flex-col sm:px-2 sm:py-3.5 dark:border-white/10 dark:bg-[#11151B]/95"
          >
            <div className="hidden flex-col items-center sm:flex">
              <span className="font-display text-2xl font-semibold leading-none tracking-wide tabular-nums">
                {clock}
              </span>
              <span className="mt-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                CarPlay
              </span>
            </div>

            <div className="flex flex-1 items-center justify-around gap-1 sm:flex-col sm:justify-center sm:gap-1.5">
              {PRESET_ORDER.map((id) => {
                const Icon = getPresetIcon(id);
                const active = presetId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectPreset(id)}
                    aria-label={FOG_PRESETS[id].label}
                    className={`flex min-h-[48px] min-w-[48px] flex-col items-center justify-center rounded-xl px-1.5 py-1.5 transition-colors sm:w-full ${
                      active
                        ? id === 'night'
                          ? 'bg-emerald-500 text-slate-950 shadow-sm'
                          : 'bg-amber-500 text-slate-950 shadow-sm'
                        : 'text-slate-600 hover:bg-black/[0.06] dark:text-slate-300 dark:hover:bg-white/[0.08]'
                    }`}
                  >
                    <Icon className="h-5 w-5 shrink-0" />
                    <span className="mt-0.5 text-[10px] font-semibold leading-none">
                      {FOG_PRESETS[id].shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 sm:w-full sm:flex-col sm:gap-1.5 sm:border-t sm:border-black/8 sm:pt-2.5 sm:dark:border-white/10">
              <button
                type="button"
                onClick={() => setSplitEnabled((prev) => !prev)}
                aria-label="Toggle split compare"
                title="Compare Before / After"
                className={`flex h-12 w-12 items-center justify-center rounded-xl transition-colors sm:w-full ${
                  splitEnabled
                    ? 'bg-amber-500/20 text-amber-700 dark:text-amber-400'
                    : 'text-slate-600 hover:bg-black/[0.06] dark:text-slate-300 dark:hover:bg-white/[0.08]'
                }`}
              >
                <Columns2 className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setSourceModalOpen(true)}
                aria-label="Switch camera source"
                title="Camera Source"
                className="flex h-12 w-12 items-center justify-center rounded-xl text-slate-700 transition-colors hover:bg-black/[0.06] sm:w-full dark:text-slate-200 dark:hover:bg-white/[0.08]"
              >
                <Video className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setTuningOpen(true)}
                aria-label="Open optics and layout settings"
                title="Display & Optics"
                className="flex h-12 w-12 items-center justify-center rounded-xl text-slate-700 transition-colors hover:bg-black/[0.06] sm:w-full dark:text-slate-200 dark:hover:bg-white/[0.08]"
              >
                <SlidersHorizontal className="h-5 w-5" />
              </button>
            </div>
          </nav>

          {cameraViewport}
        </div>
      ) : layout === 'android-auto' ? (
        <div className="flex h-full w-full flex-col overflow-hidden">
          {cameraViewport}

          <nav
            aria-label="Android Auto dock"
            className="flex shrink-0 items-center justify-between gap-3 border-t border-black/10 bg-white px-4 py-2.5 pb-safe sm:h-[78px] sm:px-6 dark:border-white/10 dark:bg-[#0E1217]"
          >
            <div className="hidden min-w-[110px] items-center gap-3 md:flex">
              <span className="font-display text-3xl font-semibold leading-none tracking-wide tabular-nums">
                {clock}
              </span>
              <div className="text-[11px] leading-tight text-slate-500 dark:text-slate-400">
                <div className="font-semibold text-slate-700 dark:text-slate-200">Android Auto</div>
                <div>{isLiveCamera ? 'Live' : 'Ready'}</div>
              </div>
            </div>

            <div className="flex flex-1 items-center justify-center gap-1.5 overflow-x-auto">
              {PRESET_ORDER.map((id) => {
                const Icon = getPresetIcon(id);
                const active = presetId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectPreset(id)}
                    className={`flex min-h-[50px] shrink-0 items-center gap-2 whitespace-nowrap rounded-2xl px-3.5 text-sm font-semibold transition-colors sm:px-5 ${
                      active
                        ? id === 'night'
                          ? 'bg-emerald-500 text-slate-950 shadow-sm'
                          : 'bg-amber-500 text-slate-950 shadow-sm'
                        : 'bg-black/[0.04] text-slate-700 hover:bg-black/[0.08] dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/[0.12]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{FOG_PRESETS[id].shortLabel}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setSplitEnabled((prev) => !prev)}
                aria-label="Toggle split compare"
                title="Compare Before / After"
                className={`flex h-12 w-12 items-center justify-center rounded-2xl transition-colors ${
                  splitEnabled
                    ? 'bg-amber-500/20 text-amber-700 dark:text-amber-400'
                    : 'bg-black/[0.04] text-slate-700 hover:bg-black/[0.08] dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/[0.12]'
                }`}
              >
                <Columns2 className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setSourceModalOpen(true)}
                aria-label="Camera source"
                title="Camera Source"
                className="flex h-12 items-center gap-2 whitespace-nowrap rounded-2xl bg-black/[0.04] px-3.5 text-sm font-medium text-slate-800 transition-colors hover:bg-black/[0.08] dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.12]"
              >
                <Video className="h-5 w-5 shrink-0" />
                <span className="hidden lg:inline">Source</span>
              </button>
              <button
                type="button"
                onClick={() => setTuningOpen(true)}
                aria-label="Display and optics settings"
                title="Display & Optics"
                className="flex h-12 items-center gap-2 whitespace-nowrap rounded-2xl bg-black/[0.04] px-3.5 text-sm font-medium text-slate-800 transition-colors hover:bg-black/[0.08] dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.12]"
              >
                <Sparkles className="h-5 w-5 shrink-0" />
                <span className="hidden lg:inline">Optics</span>
              </button>
            </div>
          </nav>
        </div>
      ) : (
        <div className="h-full w-full" onPointerMove={bumpHud}>
          {cameraViewport}
        </div>
      )}

      {/* Modals & Drawers */}
      <SourceModal
        open={sourceModalOpen}
        onClose={() => setSourceModalOpen(false)}
        currentSource={source}
        activeRole={activeRole}
        onSelectCarRole={handleSelectCarRole}
        savedCustomUrl={savedCustomUrl}
        onSaveCustomUrl={setSavedCustomUrl}
        onOpenDirectLinks={() => setCarSetupOpen(true)}
        onStopCamera={handleStopCamera}
        onSelectSource={handleSelectSource}
      />

      <TuningDrawer
        open={tuningOpen}
        onClose={() => setTuningOpen(false)}
        layout={layout}
        onLayoutChange={setLayout}
        presetId={presetId}
        onSelectPreset={handleSelectPreset}
        params={params}
        onParamChange={handleParamChange}
        onResetPreset={handleResetPreset}
        splitEnabled={splitEnabled}
        onToggleSplit={() => setSplitEnabled((prev) => !prev)}
        mirror={mirror}
        onToggleMirror={() => setMirror((prev) => !prev)}
        showGuides={showGuides}
        onToggleGuides={() => setShowGuides((prev) => !prev)}
        guideMode={guideMode}
        onGuideModeChange={(mode) => {
          setGuideMode(mode);
          setShowGuides(true);
        }}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        wakeSupported={wakeLock.supported}
        wakeEnabled={wakeLock.enabled}
        onToggleWake={wakeLock.toggle}
        onSnapshot={handleSnapshot}
        onOpenCarSetup={() => setCarSetupOpen(true)}
      />

      <CarSetupModal open={carSetupOpen} onClose={() => setCarSetupOpen(false)} />

      <DashcamModal
        open={dashcamOpen}
        onClose={() => setDashcamOpen(false)}
        supported={dashcam.supported}
        isRecording={dashcam.isRecording}
        elapsedSec={dashcam.elapsedSec}
        bufferDurationSec={dashcam.bufferDurationSec}
        onBufferDurationChange={dashcam.setBufferDurationSec}
        gSensorEnabled={dashcam.gSensorEnabled}
        onToggleGSensor={() => void dashcam.toggleGSensor()}
        sensitivity={dashcam.sensitivity}
        onSensitivityChange={dashcam.setSensitivity}
        lastPeakG={dashcam.lastPeakG}
        clips={dashcam.clips}
        clipsLoading={dashcam.clipsLoading}
        onStartRecording={() => void dashcam.startRecording()}
        onStopRecording={() => void dashcam.stopRecording(true)}
        onSaveIncident={() => void dashcam.saveIncidentNow('incident')}
        onToggleClipLock={(id, nextLocked) => void dashcam.toggleClipLock(id, nextLocked)}
        onDeleteClip={(id) => void dashcam.removeClip(id)}
      />
    </div>
  );
}
