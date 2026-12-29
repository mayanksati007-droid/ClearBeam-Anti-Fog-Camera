import {useCallback, useEffect, useRef, useState} from 'react';
import {
  Camera,
  Car,
  Circle,
  CloudFog,
  CloudRain,
  Columns2,
  Eye,
  Grid2x2,
  Home,
  Maximize2,
  Minimize2,
  Moon,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sunrise,
  SwitchCamera,
  Video,
  WifiOff,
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
import {StartCameraHub} from './components/StartCameraHub';
import {EasyWorkspace} from './components/EasyWorkspace';
import {DynamicFogBackground} from './components/DynamicFogBackground';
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
      return CloudFog;
    case 'dense':
      return CloudRain;
    case 'night':
      return Moon;
    case 'edge':
      return Sunrise;
  }
}

const NV_CYCLE: NightVisionMode[] = ['off', 'ir-mono', 'emerald', 'thermal'];

export default function App() {
  const canvasHandleRef = useRef<AntiFogCanvasHandle>(null);
  const clock = useClock();
  const isOnline = useOnlineStatus();
  const wakeLock = useWakeLock(true);

  const [layout, setLayout] = useState<CockpitLayout>(() =>
    readStorage<CockpitLayout>(STORAGE_KEYS.layoutV2, 'easy')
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
  const [showStartHub, setShowStartHub] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const qs = new URLSearchParams(window.location.search);
    return !(
      qs.has('layout') ||
      qs.has('cam') ||
      qs.has('source') ||
      qs.has('nv') ||
      qs.has('preset') ||
      qs.has('skipHub')
    );
  });
  const [autoCrashGuard, setAutoCrashGuard] = useState<boolean>(() =>
    readStorage<boolean>(STORAGE_KEYS.autoCrashGuard, true)
  );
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
      metaTheme.setAttribute('content', theme === 'dark' ? '#040B16' : '#DCE8F6');
    }
  }, [theme]);

  // Persist preferences
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.layoutV2, JSON.stringify(layout));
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
      window.localStorage.setItem(STORAGE_KEYS.autoCrashGuard, JSON.stringify(autoCrashGuard));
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
    autoCrashGuard,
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
    if (
      layoutParam === 'easy' ||
      layoutParam === 'carplay' ||
      layoutParam === 'android-auto' ||
      layoutParam === 'fullscreen'
    ) {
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

  // Intentionally do NOT auto-start video recording when the camera opens.
  // Users decide when to record manually; Crash Guard auto-starts only on jolt/impact.
  const handleLiveStreamReady = useCallback(() => {
    if (autoCrashGuard && !dashcam.gSensorEnabled && dashcam.gSensorSupported) {
      const dme = DeviceMotionEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      // Only auto-arm silently when no interactive permission dialog is required
      if (typeof dme.requestPermission !== 'function') {
        void dashcam.enableGSensor(true);
      }
    }
  }, [autoCrashGuard, dashcam]);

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
      setShowStartHub(false);
      if (activeRole === 'quad') {
        setActiveRole('front');
      } else {
        setSlotSources((prev) => ({...prev, [activeRole]: next}));
      }
      if (next.type === 'photo') {
        setSplitEnabled(true);
      }
      showToast(`Switched to ${next.label}`);
    },
    [activeRole, showToast]
  );

  const handleStartFromHub = useCallback(
    (facing: 'environment' | 'user') => {
      setActiveRole(facing === 'environment' ? 'front' : 'cabin');
      setMirror(facing === 'user');
      setZoom(1.0);
      setPanY(0.0);
      setShowGuides(false);
      setSplitEnabled(false);
      setShowStartHub(false);
      setSource({
        type: 'camera',
        label: facing === 'environment' ? 'Rear / Main Camera' : 'Front / Desktop Camera',
        facingMode: facing,
        cameraKind: facing === 'environment' ? 'mobile-rear' : 'desktop',
      });
      if (autoCrashGuard && !dashcam.gSensorEnabled) {
        void dashcam.enableGSensor(true);
      }
      showToast(
        autoCrashGuard
          ? 'Camera ready · Crash Guard armed (not recording)'
          : 'Camera ready (not recording)'
      );
    },
    [autoCrashGuard, dashcam, showToast]
  );

  const handlePickPhotoFromHub = useCallback(
    (file: File) => {
      const objectUrl = URL.createObjectURL(file);
      setActiveRole('front');
      setMirror(false);
      setZoom(1.0);
      setPanY(0.0);
      setShowGuides(false);
      setSplitEnabled(true);
      setShowStartHub(false);
      setSource({
        type: 'photo',
        label: file.name,
        fileUrl: objectUrl,
        fileName: file.name,
      });
      showToast('Photo loaded — drag slider to compare');
    },
    [showToast]
  );

  const handleTrySampleFromHub = useCallback(() => {
    setActiveRole('front');
    setMirror(false);
    setZoom(1.0);
    setPanY(0.0);
    setShowGuides(false);
    setSplitEnabled(true);
    setShowStartHub(false);
    setSource({
      type: 'demo-day',
      label: DEMO_SCENES.day.label,
    });
    showToast('Sample fog scene — drag slider to compare');
  }, [showToast]);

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
    const wasRecording = dashcam.isRecording;
    if (wasRecording) {
      void dashcam.stopRecording(true);
    }
    if (activeRole === 'quad') {
      setActiveRole('front');
      setSource({type: 'demo-day', label: DEMO_SCENES.day.label});
      setMirror(false);
      setZoom(1.0);
      setPanY(0.0);
      setShowGuides(false);
      showToast(wasRecording ? 'Camera stopped · recording saved' : 'Camera stopped');
      return;
    }
    const spec = CAR_CAMERA_SPECS[activeRole];
    setSource({type: spec.defaultDemo, label: spec.label});
    setSlotSources((prev) => {
      const copy = {...prev};
      delete copy[activeRole];
      return copy;
    });
    showToast(wasRecording ? 'Camera stopped · recording saved' : 'Camera stopped');
  }, [activeRole, dashcam, showToast]);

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
                    : source.type === 'photo'
                      ? source.fileName || 'Uploaded Photo'
                      : source.type === 'embed'
                        ? 'Embedded Link'
                        : 'Remote Stream';

  // Shared live canvas / quad viewport element
  const rawCanvasElement =
    activeRole === 'quad' ? (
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
        onLiveStreamReady={handleLiveStreamReady}
        onCanvasTap={bumpHud}
        roundedFrame={layout === 'carplay'}
      />
    );

  // Camera Viewport shared across CarPlay, Android Auto, and Fullscreen layouts
  const cameraViewport = (
    <div className="relative h-full min-h-0 flex-1 overflow-hidden">
      {rawCanvasElement}

      {/* Top Scrim Metadata & Utility Actions */}
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-end gap-2 bg-gradient-to-b from-[#040B16]/82 via-[#040B16]/35 to-transparent px-3 pb-8 pt-3 transition-opacity duration-200 sm:items-start sm:justify-between sm:gap-3 sm:px-5 sm:pt-3.5 ${
          layout === 'fullscreen' && !hudVisible ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div className="hidden min-w-0 sm:block">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <span className="truncate font-display text-lg tracking-wide">ClearBeam</span>
            <span aria-hidden="true" className="text-sky-200/45">
              ·
            </span>
            <span className="truncate text-xs font-medium text-sky-50/90">
              {activeRole === 'quad' ? 'All 4 Cameras' : CAR_CAMERA_SPECS[activeRole].label}
            </span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-sky-100/75 tabular-nums">
            <span className="truncate">{sourceStatusText}</span>
            {nvActive && (
              <>
                <span aria-hidden="true" className="text-sky-200/40">
                  ·
                </span>
                <span className="shrink-0 whitespace-nowrap font-medium text-sky-300">
                  Night Vision ({nvLabel})
                </span>
              </>
            )}
            {fps !== null && source.type !== 'embed' && activeRole !== 'quad' && (
              <>
                <span aria-hidden="true" className="text-sky-200/40">
                  ·
                </span>
                <span className="shrink-0 whitespace-nowrap font-mono">{fps} fps</span>
              </>
            )}
            {wakeLock.active && (
              <>
                <span aria-hidden="true" className="text-sky-200/40">
                  ·
                </span>
                <span className="shrink-0 whitespace-nowrap">Screen Awake</span>
              </>
            )}
          </div>
        </div>

        <div className="pointer-events-auto flex max-w-full shrink-0 items-center gap-1.5 overflow-x-auto sm:gap-2">
          {/* Quick Dashcam / Incident Recorder */}
          {dashcam.isRecording && (
            <button
              type="button"
              onClick={() => void dashcam.saveIncidentNow('incident')}
              title="Lock & Save Rolling Incident Video"
              className="flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-red-300/60 bg-red-600/90 px-3 text-xs font-semibold text-white shadow-[0_0_18px_rgba(239,68,68,0.4)] backdrop-blur-xl transition-colors hover:bg-red-500"
            >
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Save Event</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setDashcamOpen(true)}
            title="Dashcam & Accident Recorder"
            className={`flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 text-xs font-semibold backdrop-blur-xl transition-all sm:px-3 ${
              dashcam.isRecording
                ? 'border-red-400/70 bg-red-950/75 text-red-100 shadow-[0_0_16px_rgba(239,68,68,0.32)] hover:bg-red-900/80'
                : 'border-sky-200/25 bg-[#08172B]/60 text-sky-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] hover:bg-[#0E2747]/75'
            }`}
          >
            <Circle
              className={`h-3 w-3 shrink-0 ${
                dashcam.isRecording ? 'fill-red-500 text-red-500' : 'text-sky-200/80'
              }`}
            />
            <span className="tabular-nums">
              {dashcam.isRecording
                ? `REC ${formatDuration(dashcam.elapsedSec)}`
                : dashcam.clips.length > 0
                  ? `Footage (${dashcam.clips.length})`
                  : 'Dashcam'}
            </span>
          </button>

          {/* Quick Night Vision Toggle */}
          <button
            type="button"
            onClick={handleCycleNightVision}
            title="Cycle Night Vision (Off / IR / Phosphor / Thermal)"
            className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-semibold backdrop-blur-xl transition-all ${
              nvActive
                ? 'border-sky-300/90 bg-gradient-to-b from-[#2A85C8]/88 to-[#124B7C]/88 text-white shadow-[0_0_20px_rgba(56,189,248,0.42),inset_0_1px_0_rgba(255,255,255,0.4)]'
                : 'w-11 border-sky-200/25 bg-[#08172B]/60 px-0 text-sky-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] hover:bg-[#0E2747]/75 md:w-auto md:px-3'
            }`}
          >
            <Moon className="h-4 w-4 shrink-0" />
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
              className="flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-sky-200/25 bg-[#08172B]/60 px-3 text-xs font-semibold text-sky-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl transition-colors hover:bg-[#0E2747]/75"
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
              className="flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-sky-300/65 bg-[#08172B]/72 px-3 text-xs font-semibold text-sky-200 shadow-[0_0_18px_rgba(56,189,248,0.28)] backdrop-blur-xl transition-colors hover:bg-[#0E2747]/85 sm:px-3.5"
            >
              <Square className="h-3.5 w-3.5 shrink-0 fill-current" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSourceModalOpen(true)}
              className="flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/90 bg-gradient-to-b from-white to-[#DCEEFF] px-3 text-xs font-bold text-[#0A2547] shadow-[0_0_24px_rgba(125,211,252,0.42)] transition-all hover:to-[#EBF6FF] sm:px-3.5"
            >
              <Video className="h-4 w-4 shrink-0" />
              <span className="sm:hidden">Start</span>
              <span className="hidden sm:inline">Start Camera</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowStartHub(true)}
            aria-label="Open Start Camera screen"
            title="Start Camera Hub"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-sky-200/25 bg-[#08172B]/60 text-sky-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl transition-colors hover:bg-[#0E2747]/75"
          >
            <Home className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setCarSetupOpen(true)}
            aria-label="In-car setup guide"
            title="CarPlay & Android Auto Setup"
            className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-sky-200/25 bg-[#08172B]/60 text-sky-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl transition-colors hover:bg-[#0E2747]/75 sm:flex"
          >
            <Car className="h-4 w-4" />
          </button>

          {source.type !== 'embed' && activeRole !== 'quad' && (
            <button
              type="button"
              onClick={handleSnapshot}
              aria-label="Save snapshot"
              title="Save Snapshot"
              className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-sky-200/25 bg-[#08172B]/60 text-sky-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl transition-colors hover:bg-[#0E2747]/75 sm:flex"
            >
              <Camera className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-sky-200/25 bg-[#08172B]/60 text-sky-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl transition-colors hover:bg-[#0E2747]/75"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Quick Car Camera Position Selector Bar */}
      {layout !== 'fullscreen' && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex justify-center bg-gradient-to-t from-[#040B16]/82 via-[#040B16]/30 to-transparent px-2.5 pb-3 pt-8 sm:px-3">
          <div className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl border border-sky-200/24 bg-[#08172B]/72 p-1.5 pr-2.5 shadow-[0_12px_36px_rgba(2,10,24,0.48),inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-2xl">
            {CAR_CAMERA_ORDER.map((role) => {
              const active = activeRole === role;
              const isQuad = role === 'quad';
              const label = isQuad ? 'All 4' : CAR_CAMERA_SPECS[role].shortLabel;
              return (
                <button
                  key={role}
                  type="button"
                  onClick={() => handleSelectCarRole(role)}
                  className={`flex min-h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 text-[11px] font-semibold transition-all sm:px-3.5 sm:text-xs ${
                    active
                      ? role === 'rear'
                        ? 'border-red-300/80 bg-gradient-to-b from-red-500/95 to-red-700/95 text-white shadow-[0_0_18px_rgba(239,68,68,0.45),inset_0_1px_0_rgba(255,255,255,0.3)]'
                        : 'border-sky-300/90 bg-gradient-to-b from-[#2A85C8]/90 to-[#124B7C]/90 text-white shadow-[0_0_20px_rgba(56,189,248,0.42),inset_0_1px_0_rgba(255,255,255,0.4)]'
                      : 'border-transparent text-sky-100/85 hover:bg-white/[0.1]'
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
          className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col items-center gap-2 bg-gradient-to-t from-[#040B16]/85 via-[#040B16]/35 to-transparent px-3 pb-5 pt-10 transition-opacity duration-200 sm:px-4 ${
            hudVisible ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <div className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl border border-sky-200/24 bg-[#08172B]/72 p-1.5 pr-2 shadow-[0_12px_36px_rgba(2,10,24,0.48),inset_0_1px_0_rgba(255,255,255,0.16)] backdrop-blur-2xl">
            {CAR_CAMERA_ORDER.map((role) => {
              const active = activeRole === role;
              return (
                <button
                  key={role}
                  type="button"
                  onClick={() => handleSelectCarRole(role)}
                  className={`min-h-[42px] shrink-0 whitespace-nowrap rounded-xl border px-2.5 text-[11px] font-semibold transition-all sm:px-3 sm:text-xs ${
                    active
                      ? role === 'rear'
                        ? 'border-red-300/80 bg-gradient-to-b from-red-500/95 to-red-700/95 text-white shadow-[0_0_18px_rgba(239,68,68,0.45)]'
                        : 'border-sky-300/90 bg-gradient-to-b from-[#2A85C8]/90 to-[#124B7C]/90 text-white shadow-[0_0_20px_rgba(56,189,248,0.42),inset_0_1px_0_rgba(255,255,255,0.4)]'
                      : 'border-transparent text-sky-100/85 hover:bg-white/[0.1]'
                  }`}
                >
                  {role === 'quad' ? 'All 4' : CAR_CAMERA_SPECS[role].shortLabel}
                </button>
              );
            })}
            <div className="mx-1 h-6 w-px shrink-0 bg-sky-200/20" />
            <button
              type="button"
              onClick={() => setSourceModalOpen(true)}
              aria-label="Camera source"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sky-50/90 hover:bg-white/[0.12]"
            >
              <Video className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setTuningOpen(true)}
              aria-label="Display and optics settings"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sky-50/90 hover:bg-white/[0.12]"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* G-Sensor Impact Alert Banner */}
      {dashcam.impactBanner && (
        <div className="pointer-events-none absolute left-1/2 top-20 z-40 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-xl border border-red-300/60 bg-red-600/92 px-4 py-2.5 text-xs font-semibold text-white shadow-2xl backdrop-blur-xl">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{dashcam.impactBanner}</span>
        </div>
      )}

      {/* Subtle Toast feedback positioned above the camera angle bar */}
      {toast && (
        <div
          className={`pointer-events-none absolute left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-xl border border-sky-200/30 bg-[#07162A]/88 px-4 py-2.5 text-xs font-medium text-white shadow-xl backdrop-blur-2xl ${
            layout === 'fullscreen' ? 'bottom-20' : 'bottom-[78px]'
          }`}
        >
          {toast}
        </div>
      )}

      {/* Real offline connectivity warning */}
      {!isOnline && (
        <div className="pointer-events-none absolute bottom-20 left-4 z-40 flex items-center gap-2 rounded-xl border border-sky-300/45 bg-[#081A33]/90 px-3.5 py-2 text-xs font-semibold text-sky-100 shadow-lg backdrop-blur-xl">
          <WifiOff className="h-4 w-4 shrink-0 text-sky-300" />
          <span>Offline · Using cached app &amp; local camera</span>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#DCE8F6] text-[#0A2547] dark:bg-[#040B16] dark:text-[#F4F6F8]">
      {layout === 'easy' ? (
        <EasyWorkspace
          layout={layout}
          onLayoutChange={setLayout}
          activeRole={activeRole}
          onSelectCarRole={handleSelectCarRole}
          presetId={presetId}
          onSelectPreset={handleSelectPreset}
          dehazeStrength={params.dehaze}
          onDehazeChange={(val) => handleParamChange('dehaze', val)}
          nightVision={params.nightVision ?? 'off'}
          onCycleNightVision={handleCycleNightVision}
          splitEnabled={splitEnabled && source.type !== 'embed'}
          onToggleSplit={() => setSplitEnabled((prev) => !prev)}
          isLiveCamera={isLiveCamera}
          isHardwareCamera={source.type === 'camera'}
          onStartCamera={() => handleStartFromHub('environment')}
          onStopCamera={handleStopCamera}
          onFlipCamera={handleFlipCamera}
          onSnapshot={handleSnapshot}
          isRecording={dashcam.isRecording}
          autoCrashActive={dashcam.autoCrashActive}
          elapsedSec={dashcam.elapsedSec}
          onStartRecording={() => void dashcam.startRecording(false)}
          onStopRecording={() => void dashcam.stopRecording(true)}
          onSaveIncident={() => void dashcam.saveIncidentNow('incident')}
          gSensorEnabled={dashcam.gSensorEnabled}
          onToggleGSensor={() => void dashcam.toggleGSensor()}
          sensitivity={dashcam.sensitivity}
          onSensitivityChange={dashcam.setSensitivity}
          lastPeakG={dashcam.lastPeakG}
          savedClipCount={dashcam.clips.length}
          onOpenDashcam={() => setDashcamOpen(true)}
          onOpenSources={() => setSourceModalOpen(true)}
          onOpenTuning={() => setTuningOpen(true)}
          onOpenCarSetup={() => setCarSetupOpen(true)}
          onOpenStartHub={() => setShowStartHub(true)}
          onPickPhoto={handlePickPhotoFromHub}
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          isOnline={isOnline}
          sourceLabel={sourceStatusText}
          fps={fps}
          toast={toast}
          impactBanner={dashcam.impactBanner}
          canSnapshot={source.type !== 'embed' && activeRole !== 'quad'}
        >
          {rawCanvasElement}
        </EasyWorkspace>
      ) : layout === 'carplay' ? (
        <div className="relative flex h-full w-full flex-col-reverse gap-2.5 overflow-hidden p-2.5 pb-safe pl-safe pr-safe pt-safe sm:flex-row sm:gap-3 sm:p-3">
          <DynamicFogBackground intensity="subtle" />

          <nav
            aria-label="CarPlay dock"
            className="relative z-10 flex shrink-0 items-center justify-between gap-2 rounded-2xl border border-white/55 bg-white/60 px-2.5 py-2 shadow-[0_12px_36px_rgba(2,10,24,0.2),inset_0_1px_0_rgba(255,255,255,0.65)] backdrop-blur-2xl sm:w-[94px] sm:flex-col sm:px-2 sm:py-3.5 dark:border-sky-200/22 dark:bg-[#08172B]/72 dark:shadow-[0_12px_36px_rgba(2,10,24,0.45),inset_0_1px_0_rgba(255,255,255,0.16)]"
          >
            <div className="hidden flex-col items-center sm:flex">
              <span className="font-display text-2xl font-semibold leading-none tracking-wide tabular-nums text-[#0A2547] dark:text-white">
                {clock}
              </span>
              <span className="mt-1 text-[10px] font-medium text-sky-700/80 dark:text-sky-200/70">
                CarPlay
              </span>
            </div>

            <div className="flex flex-1 items-center justify-around gap-1 overflow-x-auto sm:flex-col sm:justify-center sm:gap-1.5">
              {PRESET_ORDER.map((id) => {
                const Icon = getPresetIcon(id);
                const active = presetId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectPreset(id)}
                    aria-label={FOG_PRESETS[id].label}
                    className={`flex min-h-[48px] min-w-[48px] shrink-0 flex-col items-center justify-center rounded-xl border px-1.5 py-1.5 transition-all sm:w-full ${
                      active
                        ? 'border-sky-300/90 bg-gradient-to-b from-[#2A85C8]/90 to-[#124B7C]/90 text-white shadow-[0_0_20px_rgba(56,189,248,0.42),inset_0_1px_0_rgba(255,255,255,0.4)]'
                        : 'border-transparent text-slate-700 hover:bg-white/45 dark:text-sky-100/80 dark:hover:bg-white/[0.1]'
                    }`}
                  >
                    <Icon className="h-5 w-5 shrink-0" />
                    <span className="mt-0.5 whitespace-nowrap text-[10px] font-semibold leading-none">
                      {FOG_PRESETS[id].shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex shrink-0 items-center gap-1 sm:w-full sm:flex-col sm:gap-1.5 sm:border-t sm:border-black/8 sm:pt-2.5 sm:dark:border-sky-200/15">
              <button
                type="button"
                onClick={() => setSplitEnabled((prev) => !prev)}
                aria-label="Toggle split compare"
                title="Compare Before / After"
                className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-all sm:h-12 sm:w-full ${
                  splitEnabled
                    ? 'border-sky-300/80 bg-sky-500/20 text-sky-800 shadow-[0_0_14px_rgba(56,189,248,0.28)] dark:border-sky-300/70 dark:bg-sky-400/20 dark:text-sky-100'
                    : 'border-transparent text-slate-700 hover:bg-white/45 dark:text-sky-100/80 dark:hover:bg-white/[0.1]'
                }`}
              >
                <Columns2 className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setSourceModalOpen(true)}
                aria-label="Switch camera source"
                title="Camera Source"
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-transparent text-slate-700 transition-colors hover:bg-white/45 sm:h-12 sm:w-full dark:text-sky-100/85 dark:hover:bg-white/[0.1]"
              >
                <Video className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setTuningOpen(true)}
                aria-label="Open optics and layout settings"
                title="Display & Optics"
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-transparent text-slate-700 transition-colors hover:bg-white/45 sm:h-12 sm:w-full dark:text-sky-100/85 dark:hover:bg-white/[0.1]"
              >
                <SlidersHorizontal className="h-5 w-5" />
              </button>
            </div>
          </nav>

          <div className="relative z-10 flex min-h-0 min-w-0 flex-1 overflow-hidden">
            {cameraViewport}
          </div>
        </div>
      ) : layout === 'android-auto' ? (
        <div className="relative flex h-full w-full flex-col overflow-hidden">
          <DynamicFogBackground intensity="subtle" />

          <div className="relative z-10 flex min-h-0 flex-1 overflow-hidden">
            {cameraViewport}
          </div>

          <nav
            aria-label="Android Auto dock"
            className="relative z-10 flex shrink-0 items-center justify-between gap-2.5 border-t border-white/55 bg-white/60 px-3 py-2.5 pb-safe shadow-[0_-8px_32px_rgba(2,10,24,0.18),inset_0_1px_0_rgba(255,255,255,0.6)] backdrop-blur-2xl sm:h-[78px] sm:gap-3 sm:px-6 dark:border-sky-200/22 dark:bg-[#08172B]/78 dark:shadow-[0_-8px_32px_rgba(2,10,24,0.45),inset_0_1px_0_rgba(255,255,255,0.14)]"
          >
            <div className="hidden min-w-[116px] items-center gap-3 md:flex">
              <span className="font-display text-3xl font-semibold leading-none tracking-wide tabular-nums text-[#0A2547] dark:text-white">
                {clock}
              </span>
              <div className="text-[11px] leading-tight text-sky-700/80 dark:text-sky-200/70">
                <div className="font-semibold text-[#0A2547] dark:text-white">Android Auto</div>
                <div>{isLiveCamera ? 'Live' : 'Ready'}</div>
              </div>
            </div>

            <div className="flex flex-1 items-center justify-start gap-1.5 overflow-x-auto sm:justify-center">
              {PRESET_ORDER.map((id) => {
                const Icon = getPresetIcon(id);
                const active = presetId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectPreset(id)}
                    className={`flex min-h-[48px] shrink-0 items-center gap-2 whitespace-nowrap rounded-2xl border px-3.5 text-xs font-semibold transition-all sm:min-h-[50px] sm:px-5 sm:text-sm ${
                      active
                        ? 'border-sky-300/90 bg-gradient-to-b from-[#2A85C8]/90 to-[#124B7C]/90 text-white shadow-[0_0_20px_rgba(56,189,248,0.42),inset_0_1px_0_rgba(255,255,255,0.4)]'
                        : 'border-white/40 bg-white/35 text-slate-800 hover:bg-white/55 dark:border-sky-200/18 dark:bg-white/[0.06] dark:text-sky-100/85 dark:hover:bg-white/[0.12]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{FOG_PRESETS[id].shortLabel}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => setSplitEnabled((prev) => !prev)}
                aria-label="Toggle split compare"
                title="Compare Before / After"
                className={`flex h-12 w-12 items-center justify-center rounded-2xl border transition-all ${
                  splitEnabled
                    ? 'border-sky-300/80 bg-sky-500/20 text-sky-800 shadow-[0_0_14px_rgba(56,189,248,0.28)] dark:border-sky-300/70 dark:bg-sky-400/20 dark:text-sky-100'
                    : 'border-white/40 bg-white/35 text-slate-800 hover:bg-white/55 dark:border-sky-200/18 dark:bg-white/[0.06] dark:text-sky-100/85 dark:hover:bg-white/[0.12]'
                }`}
              >
                <Columns2 className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setSourceModalOpen(true)}
                aria-label="Camera source"
                title="Camera Source"
                className="flex h-12 items-center gap-2 whitespace-nowrap rounded-2xl border border-white/40 bg-white/35 px-3.5 text-sm font-medium text-slate-800 transition-colors hover:bg-white/55 dark:border-sky-200/18 dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.12]"
              >
                <Video className="h-5 w-5 shrink-0" />
                <span className="hidden lg:inline">Source</span>
              </button>
              <button
                type="button"
                onClick={() => setTuningOpen(true)}
                aria-label="Display and optics settings"
                title="Display & Optics"
                className="flex h-12 items-center gap-2 whitespace-nowrap rounded-2xl border border-white/40 bg-white/35 px-3.5 text-sm font-medium text-slate-800 transition-colors hover:bg-white/55 dark:border-sky-200/18 dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.12]"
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
        autoCrashActive={dashcam.autoCrashActive}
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
        onStartRecording={() => void dashcam.startRecording(false)}
        onStopRecording={() => void dashcam.stopRecording(true)}
        onSaveIncident={() => void dashcam.saveIncidentNow('incident')}
        onTestCrashTrigger={() => void dashcam.triggerAutoCrashCapture(2.4, true)}
        onToggleClipLock={(id, nextLocked) => void dashcam.toggleClipLock(id, nextLocked)}
        onDeleteClip={(id) => void dashcam.removeClip(id)}
      />

      <StartCameraHub
        open={showStartHub}
        dehazeStrength={params.dehaze}
        onDehazeChange={(val) => handleParamChange('dehaze', val)}
        activePreset={presetId}
        onSelectPreset={handleSelectPreset}
        autoCrashGuard={autoCrashGuard}
        onToggleAutoCrashGuard={setAutoCrashGuard}
        savedClipCount={dashcam.clips.length}
        isLiveCamera={isLiveCamera}
        onStartPrimaryCamera={handleStartFromHub}
        onOpenAllSources={() => {
          setShowStartHub(false);
          setSourceModalOpen(true);
        }}
        onPickPhoto={handlePickPhotoFromHub}
        onTrySample={handleTrySampleFromHub}
        onCloseToCockpit={() => setShowStartHub(false)}
        onOpenDashcam={() => {
          setShowStartHub(false);
          setDashcamOpen(true);
        }}
        onShareNotify={showToast}
      />
    </div>
  );
}
