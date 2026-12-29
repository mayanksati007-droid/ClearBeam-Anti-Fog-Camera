import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Camera,
  ExternalLink,
  Film,
  Globe,
  Grid2x2,
  Image as ImageIcon,
  Monitor,
  MonitorUp,
  RefreshCw,
  Smartphone,
  Square,
  Upload,
  X,
} from 'lucide-react';
import {CameraSourceState, CarCameraRole} from '../types';
import {CAR_CAMERA_ORDER, CAR_CAMERA_SPECS, DEMO_SCENES} from '../constants';

interface SourceModalProps {
  open: boolean;
  onClose: () => void;
  currentSource: CameraSourceState;
  activeRole: CarCameraRole;
  onSelectCarRole: (role: CarCameraRole) => void;
  savedCustomUrl: string;
  onSaveCustomUrl: (url: string) => void;
  onSelectSource: (source: CameraSourceState) => void;
  onStopCamera?: () => void;
  onOpenDirectLinks?: () => void;
}

interface VideoDevice {
  deviceId: string;
  label: string;
}

export function SourceModal({
  open,
  onClose,
  currentSource,
  activeRole,
  onSelectCarRole,
  savedCustomUrl,
  onSaveCustomUrl,
  onSelectSource,
  onStopCamera,
  onOpenDirectLinks,
}: SourceModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [devices, setDevices] = useState<VideoDevice[]>([]);
  const [scanning, setScanning] = useState(false);
  const [scanNotice, setScanNotice] = useState<string | null>(null);
  const [streamUrl, setStreamUrl] = useState(
    savedCustomUrl && !savedCustomUrl.includes('muse.ai') ? savedCustomUrl : ''
  );
  const [urlError, setUrlError] = useState<string | null>(null);

  const canGetUserMedia =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  const canScreenCapture =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && 'getDisplayMedia' in navigator.mediaDevices);

  const enumerateCameras = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    const list = await navigator.mediaDevices.enumerateDevices();
    return list
      .filter((d) => d.kind === 'videoinput')
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label: d.label || `Camera ${idx + 1} (Tap Scan to reveal name)`,
      }));
  }, []);

  useEffect(() => {
    if (!open || !navigator.mediaDevices?.enumerateDevices) return;
    let active = true;
    setScanNotice(null);
    enumerateCameras()
      .then((cams) => {
        if (active) setDevices(cams);
      })
      .catch(() => {
        if (active) setDevices([]);
      });
    return () => {
      active = false;
    };
  }, [open, enumerateCameras]);

  // Unlock full hardware camera names (USB, Continuity, multi-lens) without disrupting active streams unnecessarily
  const handleScanDevices = async () => {
    if (!canGetUserMedia) {
      setScanNotice('Camera discovery is not supported in this browser.');
      return;
    }
    setScanning(true);
    setScanNotice(null);
    try {
      let cams = await enumerateCameras();
      const labelsHidden =
        cams.length === 0 || cams.every((c) => c.label.includes('Tap Scan to reveal'));

      if (labelsHidden) {
        const tempStream = await navigator.mediaDevices.getUserMedia({video: true, audio: false});
        tempStream.getTracks().forEach((t) => t.stop());
        cams = await enumerateCameras();
      }

      setDevices(cams);
      if (cams.length === 0) {
        setScanNotice('No cameras were reported by this device.');
      } else {
        setScanNotice(`Found ${cams.length} camera${cams.length === 1 ? '' : 's'}.`);
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Allow camera permission in your browser to list connected camera names.'
          : 'Could not detect cameras on this device.';
      setScanNotice(message);
    } finally {
      setScanning(false);
    }
  };

  if (!open) return null;

  const isLiveFeed = currentSource.type === 'camera' || currentSource.type === 'screen';

  const validateUrl = (raw: string): string | null => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setUrlError('Enter a camera stream or share link URL.');
      return null;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        setUrlError('URL must start with http:// or https://');
        return null;
      }
      setUrlError(null);
      return parsed.toString();
    } catch {
      setUrlError('Enter a valid URL (for example https://… or http://192.168…/video).');
      return null;
    }
  };

  const handleLoadDirectStream = () => {
    const valid = validateUrl(streamUrl);
    if (!valid) return;
    onSaveCustomUrl(valid);
    onSelectSource({
      type: 'url',
      label: 'Direct Stream',
      url: valid,
    });
    onClose();
  };

  const handleLoadEmbed = () => {
    const valid = validateUrl(streamUrl);
    if (!valid) return;
    onSaveCustomUrl(valid);
    onSelectSource({
      type: 'embed',
      label: 'Embedded Link',
      url: valid,
    });
    onClose();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    onSelectSource({
      type: 'file',
      label: file.name,
      fileUrl: objectUrl,
      fileName: file.name,
    });
    e.target.value = '';
    onClose();
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    onSelectSource({
      type: 'photo',
      label: file.name,
      fileUrl: objectUrl,
      fileName: file.name,
    });
    e.target.value = '';
    onClose();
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
        {/* Header */}
        <div className="flex items-center justify-between border-b border-black/8 px-6 py-4 dark:border-sky-200/15">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-wide">
              Start Camera &amp; Sources
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Start from desktop webcam, mobile lens, detected hardware camera, screen capture, or
              demo fog feed.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close source picker"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-black/5 dark:text-slate-300 dark:hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Active live feed stop bar */}
          {isLiveFeed && onStopCamera && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-300/60 bg-sky-500/12 px-4 py-3 dark:border-sky-300/45 dark:bg-sky-400/12">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-sky-900 dark:text-sky-100">
                  Active: {currentSource.label}
                </div>
                <div className="text-xs text-slate-600 dark:text-sky-100/75">
                  Select another camera below to switch instantly or stop streaming.
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onStopCamera();
                  onClose();
                }}
                className="flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl border border-white/90 bg-gradient-to-b from-white to-[#DCEEFF] px-4 text-xs font-bold text-[#0A2547] shadow-[0_0_20px_rgba(125,211,252,0.38)] transition-all hover:to-[#EBF6FF]"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop Camera
              </button>
            </div>
          )}

          {/* Car Camera Angles (Front, Back, Blind-Spot, Hitch, Curb, Cabin, Quad 360) */}
          <section>
            <h3 className="mb-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
              Car Camera Views
            </h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {CAR_CAMERA_ORDER.map((role) => {
                const isQuad = role === 'quad';
                const label = isQuad ? 'All 4 Cameras' : CAR_CAMERA_SPECS[role].label;
                const shortSub = isQuad
                  ? '360° Quad Grid'
                  : role === 'rear'
                    ? 'Auto-mirror + Bars'
                    : role === 'tow'
                      ? '1.9× Hitch Zoom'
                      : role === 'curb'
                        ? 'Wheel Clearance'
                        : role === 'left' || role === 'right'
                          ? 'Blind-Spot View'
                          : role === 'cabin'
                            ? 'Interior Lens'
                            : 'Road Forward';
                const active = activeRole === role;
                return (
                  <button
                    key={role}
                    type="button"
                    onClick={() => {
                      onSelectCarRole(role);
                      onClose();
                    }}
                    className={`flex min-h-[58px] flex-col items-start justify-center rounded-xl border px-3 py-2.5 text-left transition-all ${
                      active
                        ? 'border-sky-300/90 bg-gradient-to-b from-[#2A85C8]/88 to-[#124B7C]/88 text-white shadow-[0_0_18px_rgba(56,189,248,0.36),inset_0_1px_0_rgba(255,255,255,0.35)]'
                        : 'border-black/10 bg-white/40 hover:border-sky-300/60 hover:bg-white/65 dark:border-sky-200/16 dark:bg-white/[0.04] dark:hover:bg-white/[0.1]'
                    }`}
                  >
                    <div className="flex w-full items-center gap-1.5">
                      {isQuad && <Grid2x2 className="h-3.5 w-3.5 shrink-0" />}
                      <span className="truncate text-xs font-semibold">{label}</span>
                    </div>
                    <span
                      className={`mt-0.5 truncate text-[11px] ${
                        active ? 'text-sky-100/85' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {shortSub}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Primary Start Camera Options: Desktop / Mobile / Capture */}
          <section>
            <h3 className="mb-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
              Start Live Camera
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {/* Desktop Webcam */}
              <button
                type="button"
                disabled={!canGetUserMedia}
                onClick={() => {
                  onSelectSource({
                    type: 'camera',
                    label: 'Desktop Webcam',
                    facingMode: 'user',
                    cameraKind: 'desktop',
                  });
                  onClose();
                }}
                className={`flex min-h-[64px] items-center gap-3.5 rounded-xl border px-4 py-3 text-left transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
                  currentSource.type === 'camera' && currentSource.cameraKind === 'desktop'
                    ? 'border-sky-300/85 bg-sky-500/18 text-sky-900 shadow-[0_0_16px_rgba(56,189,248,0.22)] dark:border-sky-300/75 dark:bg-sky-400/18 dark:text-sky-100'
                    : 'border-black/10 bg-white/40 hover:border-sky-300/60 hover:bg-white/65 dark:border-sky-200/16 dark:bg-white/[0.04] dark:hover:bg-white/[0.1]'
                }`}
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black/[0.05] dark:bg-white/[0.08]">
                  <Monitor className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">Desktop Webcam</div>
                  <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                    Laptop or external USB camera
                  </div>
                </div>
              </button>

              {/* Mobile Rear Camera */}
              <button
                type="button"
                disabled={!canGetUserMedia}
                onClick={() => {
                  onSelectSource({
                    type: 'camera',
                    label: 'Mobile Rear Camera',
                    facingMode: 'environment',
                    cameraKind: 'mobile-rear',
                  });
                  onClose();
                }}
                className={`flex min-h-[64px] items-center gap-3.5 rounded-xl border px-4 py-3 text-left transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
                  currentSource.type === 'camera' && currentSource.cameraKind === 'mobile-rear'
                    ? 'border-sky-300/85 bg-sky-500/18 text-sky-900 shadow-[0_0_16px_rgba(56,189,248,0.22)] dark:border-sky-300/75 dark:bg-sky-400/18 dark:text-sky-100'
                    : 'border-black/10 bg-white/40 hover:border-sky-300/60 hover:bg-white/65 dark:border-sky-200/16 dark:bg-white/[0.04] dark:hover:bg-white/[0.1]'
                }`}
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black/[0.05] dark:bg-white/[0.08]">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">Mobile Rear Camera</div>
                  <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                    Outward lens for windshield mount
                  </div>
                </div>
              </button>

              {/* Mobile Front Camera */}
              <button
                type="button"
                disabled={!canGetUserMedia}
                onClick={() => {
                  onSelectSource({
                    type: 'camera',
                    label: 'Mobile Front Camera',
                    facingMode: 'user',
                    cameraKind: 'mobile-front',
                  });
                  onClose();
                }}
                className={`flex min-h-[64px] items-center gap-3.5 rounded-xl border px-4 py-3 text-left transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
                  currentSource.type === 'camera' && currentSource.cameraKind === 'mobile-front'
                    ? 'border-sky-300/85 bg-sky-500/18 text-sky-900 shadow-[0_0_16px_rgba(56,189,248,0.22)] dark:border-sky-300/75 dark:bg-sky-400/18 dark:text-sky-100'
                    : 'border-black/10 bg-white/40 hover:border-sky-300/60 hover:bg-white/65 dark:border-sky-200/16 dark:bg-white/[0.04] dark:hover:bg-white/[0.1]'
                }`}
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black/[0.05] dark:bg-white/[0.08]">
                  <Camera className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">Mobile Front Camera</div>
                  <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                    Front-facing cabin lens
                  </div>
                </div>
              </button>

              {/* Screen / Window / HDMI Capture Feed */}
              <button
                type="button"
                disabled={!canScreenCapture}
                onClick={() => {
                  onSelectSource({
                    type: 'screen',
                    label: 'Screen / Capture Feed',
                  });
                  onClose();
                }}
                className={`flex min-h-[64px] items-center gap-3.5 rounded-xl border px-4 py-3 text-left transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
                  currentSource.type === 'screen'
                    ? 'border-sky-300/85 bg-sky-500/18 text-sky-900 shadow-[0_0_16px_rgba(56,189,248,0.22)] dark:border-sky-300/75 dark:bg-sky-400/18 dark:text-sky-100'
                    : 'border-black/10 bg-white/40 hover:border-sky-300/60 hover:bg-white/65 dark:border-sky-200/16 dark:bg-white/[0.04] dark:hover:bg-white/[0.1]'
                }`}
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black/[0.05] dark:bg-white/[0.08]">
                  <MonitorUp className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">Screen / Capture Feed</div>
                  <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {canScreenCapture
                      ? 'Share a tab, dashcam app, or window'
                      : 'Unavailable on this mobile browser'}
                  </div>
                </div>
              </button>
            </div>
          </section>

          {/* Supported Hardware Cameras (Enumerated Devices) */}
          <section>
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Supported Camera Devices
              </h3>
              <button
                type="button"
                onClick={() => void handleScanDevices()}
                disabled={scanning || !canGetUserMedia}
                className="flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium text-sky-700 transition-colors hover:bg-sky-500/12 disabled:opacity-50 dark:text-sky-300"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
                {scanning ? 'Scanning…' : 'Scan Cameras'}
              </button>
            </div>

            {devices.length > 0 ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {devices.map((cam) => {
                  const active =
                    currentSource.type === 'camera' && currentSource.deviceId === cam.deviceId;
                  return (
                    <button
                      key={cam.deviceId || cam.label}
                      type="button"
                      onClick={() => {
                        onSelectSource({
                          type: 'camera',
                          label: cam.label.replace(/\s*\(Tap Scan.*\)$/, ''),
                          deviceId: cam.deviceId || undefined,
                          cameraKind: 'device',
                        });
                        onClose();
                      }}
                      className={`flex min-h-[48px] items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-all ${
                        active
                          ? 'border-sky-300/85 bg-sky-500/18 text-sky-900 dark:border-sky-300/75 dark:bg-sky-400/18 dark:text-sky-100'
                          : 'border-black/10 text-slate-700 hover:bg-black/[0.04] dark:border-sky-200/16 dark:text-sky-100/85 dark:hover:bg-white/[0.08]'
                      }`}
                    >
                      <Camera className="h-4 w-4 shrink-0 text-slate-400" />
                      <span className="truncate">{cam.label}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="rounded-xl border border-black/8 bg-black/[0.02] px-4 py-3 text-xs text-slate-500 dark:border-white/10 dark:bg-white/[0.02] dark:text-slate-400">
                Tap Scan Cameras to detect built-in webcams, USB dashcams, Continuity Camera, or
                external capture devices supported by your browser.
              </p>
            )}
            {scanNotice && (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{scanNotice}</p>
            )}
          </section>

          {/* Built-in Demo Fog Feeds */}
          <section>
            <h3 className="mb-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
              Built-in Car Fog Test Scenes
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[DEMO_SCENES.day, DEMO_SCENES.night, DEMO_SCENES.rear, DEMO_SCENES.side].map((scene) => {
                const active = currentSource.type === scene.id;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => {
                      onSelectSource({
                        type: scene.id,
                        label: scene.label,
                      });
                      onClose();
                    }}
                    className={`group overflow-hidden rounded-xl border text-left transition-all ${
                      active
                        ? 'border-sky-300/90 ring-1 ring-sky-400/80 shadow-[0_0_20px_rgba(56,189,248,0.28)]'
                        : 'border-black/10 hover:border-sky-300/50 dark:border-sky-200/16 dark:hover:border-sky-300/45'
                    }`}
                  >
                    <div className="relative h-28 w-full overflow-hidden bg-slate-900">
                      <img
                        src={scene.src}
                        alt={scene.label}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </div>
                    <div className="px-3.5 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold">{scene.label}</span>
                        <ImageIcon className="h-4 w-4 shrink-0 text-slate-400" />
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                        {scene.caption}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Local Video Clip & Photo Enhancer */}
          <section>
            <h3 className="mb-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
              Photo Enhancer &amp; Local Video Clip
            </h3>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoChange}
              className="hidden"
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="video/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-xl border border-dashed border-sky-400/40 bg-white/30 px-4 py-3 text-sm font-medium text-slate-800 transition-colors hover:border-sky-400 hover:bg-sky-500/10 dark:border-sky-200/25 dark:bg-white/[0.04] dark:text-sky-100 dark:hover:border-sky-300"
              >
                <ImageIcon className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-300" />
                <span>Enhance a foggy photo</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-xl border border-dashed border-sky-400/40 bg-white/30 px-4 py-3 text-sm font-medium text-slate-800 transition-colors hover:border-sky-400 hover:bg-sky-500/10 dark:border-sky-200/25 dark:bg-white/[0.04] dark:text-sky-100 dark:hover:border-sky-300"
              >
                <Upload className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-300" />
                <span>Choose MP4 / WebM / MOV</span>
              </button>
            </div>
          </section>

          {/* Direct IP / Camera Stream URL */}
          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Direct Camera Stream URL
              </h3>
              {onOpenDirectLinks && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDirectLinks();
                  }}
                  className="text-xs font-medium text-sky-700 hover:underline dark:text-sky-300"
                >
                  Open Direct Device Links
                </button>
              )}
            </div>
            <input
              type="url"
              value={streamUrl}
              onChange={(e) => {
                setStreamUrl(e.target.value);
                if (urlError) setUrlError(null);
              }}
              placeholder="http://192.168.1.50/stream.mp4 or https://camera-url/feed"
              className="min-h-[48px] w-full rounded-xl border border-black/15 bg-white/50 px-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-400/20 dark:border-sky-200/20 dark:bg-white/[0.05] dark:text-white"
            />
            {urlError && (
              <p className="mt-2 text-xs text-red-600 dark:text-red-400">{urlError}</p>
            )}
            <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Direct video streams (MP4/WebM with CORS) run through the live anti-fog and night
              vision shader. Other camera web portals can open in Embed View.
            </p>
            <div className="mt-3 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleLoadDirectStream}
                className="flex min-h-[46px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-white/90 bg-gradient-to-b from-white to-[#DCEEFF] px-4 py-2.5 text-sm font-bold text-[#0A2547] shadow-[0_0_24px_rgba(125,211,252,0.4)] transition-all hover:to-[#EBF6FF]"
              >
                <Film className="h-4 w-4 shrink-0" />
                Load Anti-Fog Stream
              </button>
              <button
                type="button"
                onClick={handleLoadEmbed}
                className="flex min-h-[46px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-black/12 bg-white/45 px-4 py-2.5 text-sm font-medium text-slate-900 transition-colors hover:bg-white/70 dark:border-sky-200/20 dark:bg-white/[0.07] dark:text-white dark:hover:bg-white/[0.12]"
              >
                <Globe className="h-4 w-4 shrink-0" />
                Open in Embed View
              </button>
              {streamUrl.trim() && (
                <a
                  href={streamUrl.trim()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[46px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-black/15 px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-black/[0.05] dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/[0.08]"
                >
                  <ExternalLink className="h-4 w-4 shrink-0" />
                  Open Tab
                </a>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
