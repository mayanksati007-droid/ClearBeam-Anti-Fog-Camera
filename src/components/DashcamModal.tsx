import {useEffect, useState} from 'react';
import {
  Activity,
  Circle,
  Download,
  Lock,
  Play,
  ShieldAlert,
  Square,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {
  formatBytes,
  formatDuration,
  getClipRecord,
  RecordedClipMeta,
} from '../utils/clipStore';
import {ImpactSensitivity} from '../hooks/useDashcamRecorder';

interface DashcamModalProps {
  open: boolean;
  onClose: () => void;
  supported: boolean;
  isRecording: boolean;
  elapsedSec: number;
  bufferDurationSec: number;
  onBufferDurationChange: (sec: number) => void;
  gSensorEnabled: boolean;
  onToggleGSensor: () => void;
  sensitivity: ImpactSensitivity;
  onSensitivityChange: (sens: ImpactSensitivity) => void;
  lastPeakG: number | null;
  clips: RecordedClipMeta[];
  clipsLoading: boolean;
  onStartRecording: () => void;
  onStopRecording: () => void;
  onSaveIncident: () => void;
  onToggleClipLock: (id: string, nextLocked: boolean) => void;
  onDeleteClip: (id: string) => void;
}

export function DashcamModal({
  open,
  onClose,
  supported,
  isRecording,
  elapsedSec,
  bufferDurationSec,
  onBufferDurationChange,
  gSensorEnabled,
  onToggleGSensor,
  sensitivity,
  onSensitivityChange,
  lastPeakG,
  clips,
  clipsLoading,
  onStartRecording,
  onStopRecording,
  onSaveIncident,
  onToggleClipLock,
  onDeleteClip,
}: DashcamModalProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewMeta, setPreviewMeta] = useState<RecordedClipMeta | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (!open) return null;

  const handlePlay = async (clip: RecordedClipMeta) => {
    const rec = await getClipRecord(clip.id);
    if (!rec) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(rec.blob));
    setPreviewMeta(clip);
  };

  const handleDownload = async (clip: RecordedClipMeta) => {
    const rec = await getClipRecord(clip.id);
    if (!rec) return;
    const url = URL.createObjectURL(rec.blob);
    const ext = rec.mimeType.includes('mp4') ? 'mp4' : 'webm';
    const stamp = new Date(rec.createdAt).toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const link = document.createElement('a');
    link.href = url;
    link.download = `clearbeam-${rec.reason}-${stamp}.${ext}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-black/10 bg-white text-slate-900 shadow-2xl dark:border-white/10 dark:bg-[#11151B] dark:text-[#F4F6F8]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-black/8 px-6 py-4 dark:border-white/10">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-wide">
              Dashcam &amp; Accident Recorder
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Rolling loop buffer, emergency incident lock, and impact G-sensor stored locally in
              your browser.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dashcam"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-black/5 dark:text-slate-300 dark:hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {!supported && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
              MediaRecorder canvas capture is not supported in this browser. Use Chrome, Edge,
              Firefox, or Safari 15+ to record clips.
            </div>
          )}

          {/* Primary Record & Emergency Save Controls */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {isRecording ? (
              <button
                type="button"
                onClick={onStopRecording}
                className="flex min-h-[56px] items-center justify-center gap-2.5 rounded-xl border border-red-500/50 bg-red-500/15 px-4 text-sm font-semibold text-red-700 transition-colors hover:bg-red-500/25 dark:text-red-300"
              >
                <Square className="h-4 w-4 fill-current" />
                <span className="tabular-nums">Stop &amp; Save ({formatDuration(elapsedSec)})</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!supported}
                onClick={onStartRecording}
                className="flex min-h-[56px] items-center justify-center gap-2.5 rounded-xl bg-amber-500 px-4 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-50"
              >
                <Circle className="h-4 w-4 fill-current" />
                <span>Start Loop Recording</span>
              </button>
            )}

            <button
              type="button"
              disabled={!supported}
              onClick={onSaveIncident}
              className="flex min-h-[56px] items-center justify-center gap-2.5 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-red-500 disabled:opacity-50"
            >
              <ShieldAlert className="h-5 w-5 shrink-0" />
              <span>Save Incident Clip</span>
            </button>
          </div>

          {/* Recording Buffer & G-Sensor Settings */}
          <div className="grid grid-cols-1 gap-4 border-y border-black/8 py-4 sm:grid-cols-2 dark:border-white/10">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Rolling Loop Buffer
              </div>
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-black/[0.04] p-1 dark:bg-white/[0.05]">
                {[30, 60, 120].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onBufferDurationChange(sec)}
                    className={`min-h-[40px] rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                      bufferDurationSec === sec
                        ? 'bg-amber-500 text-slate-950 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-500 dark:text-slate-400">
                  Impact G-Sensor Auto-Save
                </span>
                {lastPeakG !== null && (
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    Peak {lastPeakG.toFixed(1)}G
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleGSensor}
                  className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border text-xs font-semibold transition-colors ${
                    gSensorEnabled
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'border-black/10 text-slate-700 hover:bg-black/[0.04] dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <Activity className="h-4 w-4 shrink-0" />
                  <span>{gSensorEnabled ? 'Armed' : 'Enable'}</span>
                </button>
                <div className="grid flex-1 grid-cols-3 gap-1 rounded-xl bg-black/[0.04] p-1 dark:bg-white/[0.05]">
                  {(['low', 'medium', 'high'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => onSensitivityChange(s)}
                      className={`min-h-[36px] rounded-lg text-[11px] font-semibold capitalize transition-colors ${
                        sensitivity === s
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Inline Playback Preview */}
          {previewUrl && previewMeta && (
            <div className="overflow-hidden rounded-xl border border-black/10 bg-black dark:border-white/15">
              <video
                src={previewUrl}
                controls
                autoPlay
                playsInline
                className="aspect-video w-full bg-black object-contain"
              />
              <div className="flex items-center justify-between gap-3 bg-[#0E1217] px-4 py-2.5 text-xs text-white/90">
                <div className="truncate">
                  {previewMeta.cameraLabel} · {previewMeta.modeLabel} ·{' '}
                  {formatDuration(previewMeta.durationSec)}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (previewUrl) URL.revokeObjectURL(previewUrl);
                    setPreviewUrl(null);
                    setPreviewMeta(null);
                  }}
                  className="shrink-0 font-medium text-amber-400 hover:underline"
                >
                  Close Player
                </button>
              </div>
            </div>
          )}

          {/* Saved Clips Library */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Saved Incident &amp; Loop Clips
              </h3>
              <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {clips.length} saved
              </span>
            </div>

            {clipsLoading ? (
              <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                Loading saved clips…
              </p>
            ) : clips.length === 0 ? (
              <div className="rounded-xl border border-black/8 bg-black/[0.02] px-4 py-6 text-center text-xs text-slate-500 dark:border-white/10 dark:bg-white/[0.02] dark:text-slate-400">
                No clips recorded yet. Start loop recording while driving to save rolling anti-fog
                footage and lock incident events automatically on impact.
              </div>
            ) : (
              <div className="divide-y divide-black/8 rounded-xl border border-black/10 dark:divide-white/10 dark:border-white/10">
                {clips.map((clip) => (
                  <div
                    key={clip.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                        <span className="truncate">{clip.cameraLabel}</span>
                        <span aria-hidden="true" className="text-slate-400">
                          ·
                        </span>
                        <span className="capitalize text-slate-600 dark:text-slate-300">
                          {clip.reason}
                        </span>
                        {clip.locked && (
                          <>
                            <span aria-hidden="true" className="text-slate-400">
                              ·
                            </span>
                            <span className="text-amber-600 dark:text-amber-400">Locked</span>
                          </>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        <span>{new Date(clip.createdAt).toLocaleString()}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDuration(clip.durationSec)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatBytes(clip.sizeBytes)}</span>
                        {clip.peakG ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{clip.peakG.toFixed(1)}G</span>
                          </>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handlePlay(clip)}
                        aria-label="Play clip"
                        title="Play Clip"
                        className="flex h-10 w-10 items-center justify-center rounded-xl bg-black/[0.04] text-slate-700 hover:bg-black/[0.09] dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/[0.12]"
                      >
                        <Play className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownload(clip)}
                        aria-label="Download clip"
                        title="Download Video"
                        className="flex h-10 w-10 items-center justify-center rounded-xl bg-black/[0.04] text-slate-700 hover:bg-black/[0.09] dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/[0.12]"
                      >
                        <Download className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onToggleClipLock(clip.id, !clip.locked)}
                        aria-label={clip.locked ? 'Unlock clip' : 'Lock clip'}
                        title={clip.locked ? 'Unlock Clip' : 'Lock Clip'}
                        className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
                          clip.locked
                            ? 'bg-amber-500/20 text-amber-700 dark:text-amber-400'
                            : 'bg-black/[0.04] text-slate-600 hover:bg-black/[0.09] dark:bg-white/[0.06] dark:text-slate-300 dark:hover:bg-white/[0.12]'
                        }`}
                      >
                        {clip.locked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
                      </button>
                      <button
                        type="button"
                        disabled={clip.locked}
                        onClick={() => void onDeleteClip(clip.id)}
                        aria-label="Delete clip"
                        title={clip.locked ? 'Unlock before deleting' : 'Delete Clip'}
                        className="flex h-10 w-10 items-center justify-center rounded-xl bg-black/[0.04] text-red-600 hover:bg-red-500/15 disabled:cursor-not-allowed disabled:opacity-35 dark:bg-white/[0.06] dark:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
