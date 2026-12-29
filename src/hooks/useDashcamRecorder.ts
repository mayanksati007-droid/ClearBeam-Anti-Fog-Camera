import {useCallback, useEffect, useRef, useState} from 'react';
import {
  deleteClipRecord,
  listClipRecords,
  RecordedClipMeta,
  saveClipRecord,
  updateClipLock,
} from '../utils/clipStore';

export type ImpactSensitivity = 'low' | 'medium' | 'high';

const THRESHOLD_G: Record<ImpactSensitivity, number> = {
  low: 2.8,
  medium: 2.0,
  high: 1.4,
};

function pickMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

interface UseDashcamRecorderOptions {
  getStream: () => MediaStream | null;
  cameraLabel: string;
  modeLabel: string;
  onNotify: (message: string) => void;
}

export function useDashcamRecorder({
  getStream,
  cameraLabel,
  modeLabel,
  onNotify,
}: UseDashcamRecorderOptions) {
  const [isRecording, setIsRecording] = useState(false);
  const [autoCrashActive, setAutoCrashActive] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [bufferDurationSec, setBufferDurationSec] = useState(60);
  const [gSensorEnabled, setGSensorEnabled] = useState(false);
  const [sensitivity, setSensitivity] = useState<ImpactSensitivity>('medium');
  const [lastPeakG, setLastPeakG] = useState<number | null>(null);
  const [clips, setClips] = useState<RecordedClipMeta[]>([]);
  const [clipsLoading, setClipsLoading] = useState(true);
  const [impactBanner, setImpactBanner] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Array<{blob: Blob; ts: number}>>([]);
  const startTimeRef = useRef<number>(0);
  const mimeTypeRef = useRef<string>('video/webm');
  const lastImpactTsRef = useRef<number>(0);
  const impactTimerRef = useRef<number | null>(null);
  const autoSaveTimerRef = useRef<number | null>(null);
  const metaRef = useRef({cameraLabel, modeLabel, bufferDurationSec});
  metaRef.current = {cameraLabel, modeLabel, bufferDurationSec};

  const supported =
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    'captureStream' in HTMLCanvasElement.prototype;

  const gSensorSupported =
    typeof window !== 'undefined' && 'DeviceMotionEvent' in window;

  const refreshClips = useCallback(async () => {
    try {
      const list = await listClipRecords();
      setClips(list);
    } catch {
      // Ignore storage error when IndexedDB is restricted
    } finally {
      setClipsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshClips();
  }, [refreshClips]);

  // Live elapsed timer
  useEffect(() => {
    if (!isRecording) {
      setElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startTimeRef.current) / 1000));
    }, 500);
    return () => window.clearInterval(id);
  }, [isRecording]);

  const persistCurrentBuffer = useCallback(
    async (
      reason: 'manual' | 'incident' | 'impact' | 'loop',
      locked: boolean,
      peakG?: number | null
    ) => {
      const parts = chunksRef.current.map((c) => c.blob);
      if (parts.length === 0) {
        onNotify('No recorded frames yet — wait 2 seconds and retry');
        return false;
      }

      const mimeType = mimeTypeRef.current || 'video/webm';
      const blob = new Blob(parts, {type: mimeType});
      const firstTs = chunksRef.current[0]?.ts ?? Date.now();
      const durationSec = Math.max(1, Math.round((Date.now() - firstTs) / 1000));
      const id = `clip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      await saveClipRecord({
        id,
        createdAt: Date.now(),
        durationSec,
        sizeBytes: blob.size,
        mimeType,
        cameraLabel: metaRef.current.cameraLabel,
        modeLabel: metaRef.current.modeLabel,
        reason,
        locked,
        peakG: peakG ?? null,
        blob,
      });

      await refreshClips();
      return true;
    },
    [onNotify, refreshClips]
  );

  const startRecording = useCallback(
    (silent = false) => {
      if (!supported) {
        if (!silent) onNotify('Video recording is not supported in this browser');
        return false;
      }
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        return true;
      }
      const stream = getStream();
      if (!stream) {
        if (!silent) onNotify('Switch to a single camera view to record video');
        return false;
      }

      const mimeType = pickMimeType();
      mimeTypeRef.current = mimeType || 'video/webm';
      chunksRef.current = [];
      streamRef.current = stream;

      try {
        const options: MediaRecorderOptions = mimeType
          ? {mimeType, videoBitsPerSecond: 2_800_000}
          : {videoBitsPerSecond: 2_800_000};
        const recorder = new MediaRecorder(stream, options);

        recorder.ondataavailable = (ev: BlobEvent) => {
          if (!ev.data || ev.data.size === 0) return;
          const now = Date.now();
          chunksRef.current.push({blob: ev.data, ts: now});
          // Maintain rolling ring buffer within bufferDurationSec
          const cutoff = now - metaRef.current.bufferDurationSec * 1000;
          while (chunksRef.current.length > 2 && chunksRef.current[0].ts < cutoff) {
            chunksRef.current.splice(1, 1);
          }
        };

        recorder.start(1000);
        recorderRef.current = recorder;
        startTimeRef.current = Date.now();
        setIsRecording(true);
        if (!silent) onNotify('Recording started');
        return true;
      } catch {
        if (!silent) onNotify('Could not start video recorder on this browser');
        return false;
      }
    },
    [supported, getStream, onNotify]
  );

  const stopRecording = useCallback(
    async (saveManual = true, reason: 'manual' | 'incident' | 'impact' = 'manual', locked = false, peakG?: number | null) => {
      if (autoSaveTimerRef.current) {
        window.clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
      const recorder = recorderRef.current;
      if (!recorder || recorder.state === 'inactive') {
        setIsRecording(false);
        setAutoCrashActive(false);
        return;
      }

      await new Promise<void>((resolve) => {
        recorder.addEventListener('stop', () => resolve(), {once: true});
        try {
          recorder.stop();
        } catch {
          resolve();
        }
      });

      recorderRef.current = null;
      streamRef.current = null;
      setIsRecording(false);
      setAutoCrashActive(false);

      if (saveManual) {
        try {
          const saved = await persistCurrentBuffer(reason, locked, peakG);
          if (saved) {
            onNotify(
              locked
                ? 'Locked crash clip saved to Recordings'
                : 'Recording saved to Recordings'
            );
          }
        } catch {
          onNotify('Could not save recording to local storage');
        }
      }
      chunksRef.current = [];
    },
    [persistCurrentBuffer, onNotify]
  );

  // Automatically starts recording on crash/jolt even if idle, then locks & saves the clip after aftermath window
  const triggerAutoCrashCapture = useCallback(
    async (peakG?: number | null, isTest = false) => {
      const labelPrefix = isTest
        ? 'Crash test active — auto-recording clip'
        : `Jolt / crash detected${peakG ? ` (${peakG.toFixed(1)}G)` : ''} — auto-recording started`;

      // Already recording: immediately flush & save a locked incident copy
      if (recorderRef.current && recorderRef.current.state === 'recording') {
        setAutoCrashActive(true);
        setImpactBanner(labelPrefix);
        if (impactTimerRef.current) window.clearTimeout(impactTimerRef.current);
        impactTimerRef.current = window.setTimeout(() => setImpactBanner(null), 6000);

        try {
          recorderRef.current.requestData();
        } catch {
          // Ignore if unsupported
        }
        window.setTimeout(async () => {
          try {
            const saved = await persistCurrentBuffer(isTest ? 'incident' : 'impact', true, peakG ?? null);
            if (saved) {
              onNotify(
                isTest
                  ? 'Test incident clip locked and saved'
                  : 'Crash clip locked and saved'
              );
            }
          } catch {
            onNotify('Unable to save incident clip');
          }
          setAutoCrashActive(false);
        }, 200);
        return;
      }

      // Not recording yet: start immediately and auto-save a locked clip after aftermath duration
      const started = startRecording(true);
      if (!started) {
        onNotify('Open a single camera view to record crash footage');
        return;
      }

      const captureMs = isTest ? 5000 : 15000;
      setAutoCrashActive(true);
      setImpactBanner(
        isTest
          ? 'Test jolt triggered — auto-recording for 5s'
          : `${labelPrefix} (saving in 15s)`
      );
      if (impactTimerRef.current) window.clearTimeout(impactTimerRef.current);
      impactTimerRef.current = window.setTimeout(() => setImpactBanner(null), captureMs + 1000);

      if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = window.setTimeout(() => {
        autoSaveTimerRef.current = null;
        void stopRecording(true, isTest ? 'incident' : 'impact', true, peakG ?? null);
      }, captureMs);
    },
    [startRecording, stopRecording, persistCurrentBuffer, onNotify]
  );

  const saveIncidentNow = useCallback(
    async (reason: 'incident' | 'impact' = 'incident', peakG?: number | null) => {
      if (reason === 'impact') {
        await triggerAutoCrashCapture(peakG, false);
        return;
      }

      if (!isRecording || !recorderRef.current || recorderRef.current.state !== 'recording') {
        await triggerAutoCrashCapture(peakG ?? null, false);
        return;
      }

      try {
        recorderRef.current.requestData();
      } catch {
        // Ignore if unsupported
      }

      window.setTimeout(async () => {
        try {
          const saved = await persistCurrentBuffer(reason, true, peakG ?? null);
          if (saved) {
            onNotify('Incident clip locked and saved');
          }
        } catch {
          onNotify('Unable to save incident clip');
        }
      }, 180);
    },
    [isRecording, triggerAutoCrashCapture, persistCurrentBuffer, onNotify]
  );

  const enableGSensor = useCallback(async (quiet = false): Promise<boolean> => {
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
      if (!quiet) onNotify('Motion sensor is unavailable on this device');
      return false;
    }

    const dme = DeviceMotionEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof dme.requestPermission === 'function') {
      try {
        const res = await dme.requestPermission();
        if (res !== 'granted') {
          if (!quiet) onNotify('Motion sensor permission denied');
          return false;
        }
      } catch {
        if (!quiet) onNotify('Could not enable motion sensor');
        return false;
      }
    }

    setGSensorEnabled(true);
    if (!quiet) onNotify('Crash & jolt auto-record armed');
    return true;
  }, [onNotify]);

  const toggleGSensor = useCallback(async () => {
    if (gSensorEnabled) {
      setGSensorEnabled(false);
      onNotify('Crash & jolt auto-record turned off');
      return;
    }
    await enableGSensor(false);
  }, [gSensorEnabled, enableGSensor, onNotify]);

  // Listen to real device accelerometer for sudden braking / collision / jolt spikes
  useEffect(() => {
    if (!gSensorEnabled) return;

    const handleMotion = (e: DeviceMotionEvent) => {
      const acc = e.acceleration ?? e.accelerationIncludingGravity;
      if (!acc) return;
      const x = acc.x ?? 0;
      const y = acc.y ?? 0;
      const z = acc.z ?? 0;
      const rawMag = Math.sqrt(x * x + y * y + z * z);
      const gForce = e.acceleration ? rawMag / 9.81 : Math.abs(rawMag / 9.81 - 1);
      if (gForce > 0.25) {
        setLastPeakG((prev) => (prev === null || gForce > prev ? Number(gForce.toFixed(1)) : prev));
      }

      const threshold = THRESHOLD_G[sensitivity];
      const now = Date.now();
      if (gForce >= threshold && now - lastImpactTsRef.current > 12000) {
        lastImpactTsRef.current = now;
        void triggerAutoCrashCapture(Number(gForce.toFixed(1)), false);
      }
    };

    window.addEventListener('devicemotion', handleMotion);
    return () => {
      window.removeEventListener('devicemotion', handleMotion);
    };
  }, [gSensorEnabled, sensitivity, triggerAutoCrashCapture]);

  const toggleClipLock = useCallback(
    async (id: string, nextLocked: boolean) => {
      await updateClipLock(id, nextLocked);
      await refreshClips();
    },
    [refreshClips]
  );

  const removeClip = useCallback(
    async (id: string) => {
      await deleteClipRecord(id);
      await refreshClips();
      onNotify('Clip deleted');
    },
    [refreshClips, onNotify]
  );

  // Stop recording safely on unmount
  useEffect(() => {
    return () => {
      if (impactTimerRef.current) window.clearTimeout(impactTimerRef.current);
      if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // Ignore
        }
      }
    };
  }, []);

  return {
    supported,
    gSensorSupported,
    isRecording,
    autoCrashActive,
    elapsedSec,
    bufferDurationSec,
    setBufferDurationSec,
    gSensorEnabled,
    enableGSensor,
    toggleGSensor,
    sensitivity,
    setSensitivity,
    lastPeakG,
    clips,
    clipsLoading,
    impactBanner,
    startRecording,
    stopRecording,
    saveIncidentNow,
    triggerAutoCrashCapture,
    toggleClipLock,
    removeClip,
    refreshClips,
  };
}
