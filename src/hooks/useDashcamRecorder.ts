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
  const metaRef = useRef({cameraLabel, modeLabel, bufferDurationSec});
  metaRef.current = {cameraLabel, modeLabel, bufferDurationSec};

  const supported =
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    'captureStream' in HTMLCanvasElement.prototype;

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

  const startRecording = useCallback(() => {
    if (!supported) {
      onNotify('Video recording is not supported in this browser');
      return false;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      return true;
    }
    const stream = getStream();
    if (!stream) {
      onNotify('Expand a single camera view to start dashcam recording');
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
          // Keep initialization header segment if chunk 0 carries container header
          chunksRef.current.splice(1, 1);
        }
      };

      recorder.start(1000);
      recorderRef.current = recorder;
      startTimeRef.current = Date.now();
      setIsRecording(true);
      onNotify('Dashcam loop recording started');
      return true;
    } catch {
      onNotify('Could not start video recorder on this browser');
      return false;
    }
  }, [supported, getStream, onNotify]);

  const stopRecording = useCallback(
    async (saveManual = true) => {
      const recorder = recorderRef.current;
      if (!recorder || recorder.state === 'inactive') {
        setIsRecording(false);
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

      if (saveManual) {
        try {
          const saved = await persistCurrentBuffer('manual', false);
          if (saved) onNotify('Recording saved to Dashcam Clips');
        } catch {
          onNotify('Could not save recording to local storage');
        }
      }
      chunksRef.current = [];
    },
    [persistCurrentBuffer, onNotify]
  );

  const saveIncidentNow = useCallback(
    async (reason: 'incident' | 'impact' = 'incident', peakG?: number | null) => {
      if (!isRecording || !recorderRef.current || recorderRef.current.state !== 'recording') {
        // Start recording immediately if user taps emergency save before arming loop
        const started = startRecording();
        if (started) {
          onNotify('Recording started — tap Save Event again after a few seconds to lock');
        }
        return;
      }

      // Flush latest partial chunk before sealing locked clip
      try {
        recorderRef.current.requestData();
      } catch {
        // Ignore if unsupported
      }

      window.setTimeout(async () => {
        try {
          const saved = await persistCurrentBuffer(reason, true, peakG ?? null);
          if (saved) {
            onNotify(
              reason === 'impact'
                ? 'Impact detected — locked clip saved'
                : 'Incident clip locked and saved'
            );
          }
        } catch {
          onNotify('Unable to save incident clip');
        }
      }, 180);
    },
    [isRecording, startRecording, persistCurrentBuffer, onNotify]
  );

  const toggleGSensor = useCallback(async () => {
    if (gSensorEnabled) {
      setGSensorEnabled(false);
      onNotify('Impact G-sensor disabled');
      return;
    }

    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
      onNotify('Motion G-sensor is unavailable on this device');
      return;
    }

    const dme = DeviceMotionEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof dme.requestPermission === 'function') {
      try {
        const res = await dme.requestPermission();
        if (res !== 'granted') {
          onNotify('Motion sensor permission denied');
          return;
        }
      } catch {
        onNotify('Could not enable motion sensor');
        return;
      }
    }

    setGSensorEnabled(true);
    onNotify('Impact G-sensor armed');
  }, [gSensorEnabled, onNotify]);

  // Listen to real device accelerometer for sudden braking / collision G-spikes
  useEffect(() => {
    if (!gSensorEnabled) return;

    const handleMotion = (e: DeviceMotionEvent) => {
      const acc = e.acceleration ?? e.accelerationIncludingGravity;
      if (!acc) return;
      const x = acc.x ?? 0;
      const y = acc.y ?? 0;
      const z = acc.z ?? 0;
      const rawMag = Math.sqrt(x * x + y * y + z * z);
      // Convert m/s^2 to approximate G force (subtract 1g when only including gravity is available)
      const gForce = e.acceleration ? rawMag / 9.81 : Math.abs(rawMag / 9.81 - 1);
      if (gForce > 0.25) {
        setLastPeakG((prev) => (prev === null || gForce > prev ? Number(gForce.toFixed(1)) : prev));
      }

      const threshold = THRESHOLD_G[sensitivity];
      const now = Date.now();
      if (gForce >= threshold && now - lastImpactTsRef.current > 10000) {
        lastImpactTsRef.current = now;
        const msg = `Impact ${gForce.toFixed(1)}G detected — locking incident video`;
        setImpactBanner(msg);
        if (impactTimerRef.current) window.clearTimeout(impactTimerRef.current);
        impactTimerRef.current = window.setTimeout(() => setImpactBanner(null), 5000);
        void saveIncidentNow('impact', Number(gForce.toFixed(1)));
      }
    };

    window.addEventListener('devicemotion', handleMotion);
    return () => {
      window.removeEventListener('devicemotion', handleMotion);
    };
  }, [gSensorEnabled, sensitivity, saveIncidentNow]);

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
    isRecording,
    elapsedSec,
    bufferDurationSec,
    setBufferDurationSec,
    gSensorEnabled,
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
    toggleClipLock,
    removeClip,
    refreshClips,
  };
}
