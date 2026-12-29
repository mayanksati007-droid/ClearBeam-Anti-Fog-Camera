export interface CameraOpenOptions {
  deviceId?: string;
  facingMode?: 'user' | 'environment';
}

const REAR_LABEL_RE = /\b(back|rear|environment|world|main|primary|wide)\b/i;
const FRONT_LABEL_RE = /\b(front|user|selfie|facetime|truedepth)\b/i;

function delay(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

async function tryGetStream(video: MediaTrackConstraints | true): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({
    audio: false,
    video,
  });
}

async function findRearDeviceId(): Promise<string | null> {
  if (!navigator.mediaDevices?.enumerateDevices) return null;
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const videoInputs = devices.filter((d) => d.kind === 'videoinput');
    if (videoInputs.length < 2) return null;

    // Prefer a labeled camera that clearly indicates rear/back (and not front/selfie)
    const rearByLabel = videoInputs.find(
      (d) => REAR_LABEL_RE.test(d.label) && !FRONT_LABEL_RE.test(d.label)
    );
    if (rearByLabel?.deviceId) return rearByLabel.deviceId;

    // Fallback: if front is explicitly labeled, pick the other camera
    const nonFront = videoInputs.find((d) => d.label && !FRONT_LABEL_RE.test(d.label));
    if (nonFront?.deviceId) return nonFront.deviceId;

    return null;
  } catch {
    return null;
  }
}

export function formatCameraError(err: unknown): string {
  if (!window.isSecureContext) {
    return 'Camera access requires a secure HTTPS connection (or localhost). Open this app over https:// to enable the back camera.';
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return 'Camera access is not supported in this browser. Try Safari on iOS, Chrome on Android, or Edge/Chrome on desktop.';
  }

  const name = err instanceof Error ? err.name : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Camera permission was blocked. Allow camera access in your browser site settings and tap Retry Camera.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No camera was detected on this device. Connect a camera or try another source.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'The camera is busy or still switching lenses. Close other camera apps and tap Retry Camera.';
  }
  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    return 'This device does not support the requested lens resolution. Tap Retry Camera to open the default lens.';
  }
  if (name === 'AbortError') {
    return 'Camera startup was interrupted. Tap Retry Camera to try again.';
  }
  return 'Could not start the camera on this device. Tap Retry Camera or choose another source.';
}

/**
 * Opens a live camera stream reliably across iOS Safari, Android Chrome, WebViews, and desktops.
 * Properly enforces the rear/environment lens when requested, handles hardware switching delays,
 * and falls back gracefully if exact constraints or multi-lens labels aren't available.
 */
export async function openCameraStream(
  options: CameraOpenOptions,
  hadPreviousLiveStream: boolean
): Promise<MediaStream> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error('getUserMedia unavailable');
  }

  // Give mobile camera HAL time to release the previous lens (fixes NotReadableError on front <-> back switch)
  if (hadPreviousLiveStream) {
    await delay(260);
  }

  const attemptSequence: Array<MediaTrackConstraints | true> = [];

  if (options.deviceId) {
    attemptSequence.push(
      {
        deviceId: {exact: options.deviceId},
        width: {ideal: 1280},
        height: {ideal: 720},
      },
      {deviceId: {exact: options.deviceId}},
      {deviceId: {ideal: options.deviceId}}
    );
  } else if (options.facingMode === 'environment') {
    // 1. Force physical rear/back camera (prevents browsers silently picking front webcam)
    attemptSequence.push(
      {
        facingMode: {exact: 'environment'},
        width: {ideal: 1280},
        height: {ideal: 720},
      },
      {facingMode: {exact: 'environment'}}
    );

    // 2. Try matching rear deviceId from enumerated camera labels (works on tablets/multi-cam Android)
    const rearId = await findRearDeviceId();
    if (rearId) {
      attemptSequence.push({
        deviceId: {exact: rearId},
        width: {ideal: 1280},
        height: {ideal: 720},
      });
      attemptSequence.push({deviceId: {exact: rearId}});
    }

    // 3. Soft ideal environment constraint (desktop/laptops with single webcam fall back smoothly)
    attemptSequence.push(
      {
        facingMode: {ideal: 'environment'},
        width: {ideal: 1280},
        height: {ideal: 720},
      },
      {facingMode: {ideal: 'environment'}}
    );
  } else {
    attemptSequence.push(
      {
        facingMode: {ideal: 'user'},
        width: {ideal: 1280},
        height: {ideal: 720},
      },
      {facingMode: {ideal: 'user'}}
    );
  }

  // Final universal fallback so single-camera devices always display something
  attemptSequence.push(true);

  let lastError: unknown = null;

  for (let i = 0; i < attemptSequence.length; i += 1) {
    const constraint = attemptSequence[i];
    try {
      return await tryGetStream(constraint);
    } catch (err: unknown) {
      lastError = err;
      const errName = err instanceof Error ? err.name : '';

      // Permission denied won't be fixed by trying different constraints
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        throw err;
      }

      // If hardware is momentarily busy during lens swap, wait briefly and retry the same constraint once
      if (errName === 'NotReadableError' || errName === 'TrackStartError') {
        await delay(320);
        try {
          return await tryGetStream(constraint);
        } catch (retryErr: unknown) {
          lastError = retryErr;
        }
      }
    }
  }

  throw lastError ?? new Error('Unable to open any camera');
}
