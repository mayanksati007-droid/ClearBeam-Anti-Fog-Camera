import React, {useImperativeHandle, useEffect, useRef, useState, useCallback} from 'react';
import {AlertCircle, Camera, ChevronsLeftRight, CloudFog, RefreshCw, Sparkles} from 'lucide-react';
import {CameraSourceState, GuideMode, OpticalParams, SourceType} from '../types';
import {DEMO_SCENES} from '../constants';
import {formatCameraError, openCameraStream} from '../utils/camera';

export interface AntiFogCanvasHandle {
  captureSnapshot: () => string | null;
  getStream: () => MediaStream | null;
}

interface AntiFogCanvasProps {
  source: CameraSourceState;
  params: OpticalParams;
  splitEnabled: boolean;
  splitPos: number;
  onSplitPosChange: (pos: number) => void;
  mirror: boolean;
  showGuides: boolean;
  guideMode?: GuideMode;
  zoom?: number;
  panY?: number;
  onSourceError?: (message: string | null) => void;
  onSwitchToDemo?: () => void;
  onOpenSources?: () => void;
  onFpsUpdate?: (fps: number) => void;
  onLiveStreamReady?: (sourceType: SourceType) => void;
  onCanvasTap?: () => void;
  roundedFrame?: boolean;
  compact?: boolean;
  ref?: React.Ref<AntiFogCanvasHandle>;
}

const VERTEX_SHADER = `
  attribute vec2 a_pos;
  attribute vec2 a_uv;
  varying vec2 v_uv;
  varying vec2 v_screenUv;
  uniform vec2 u_uvScale;
  uniform vec2 u_uvOffset;
  uniform float u_mirror;

  void main() {
    gl_Position = vec4(a_pos, 0.0, 1.0);
    v_screenUv = vec2(a_uv.x, 1.0 - a_uv.y);
    vec2 uv = a_uv;
    if (u_mirror > 0.5) {
      uv.x = 1.0 - uv.x;
    }
    v_uv = uv * u_uvScale + u_uvOffset;
  }
`;

const FRAGMENT_SHADER = `
  precision mediump float;
  varying vec2 v_uv;
  varying vec2 v_screenUv;

  uniform sampler2D u_tex;
  uniform vec2 u_texelSize;
  uniform float u_dehaze;
  uniform float u_contrast;
  uniform float u_shadowLift;
  uniform float u_edgeAssist;
  uniform float u_glareControl;
  uniform float u_saturation;
  uniform float u_brightness;
  uniform float u_splitEnabled;
  uniform float u_split;
  uniform float u_isNightScene;
  uniform float u_nightVision;
  uniform float u_nvGain;

  float luma(vec3 c) {
    return dot(c, vec3(0.2126, 0.7152, 0.0722));
  }

  float minChannel(vec3 c) {
    return min(c.r, min(c.g, c.b));
  }

  void main() {
    vec2 uv = clamp(v_uv, vec2(0.001), vec2(0.999));
    vec3 raw = texture2D(u_tex, uv).rgb;

    // Show unprocessed left side when split-screen compare is active
    if (u_splitEnabled > 0.5 && v_screenUv.x < u_split) {
      gl_FragColor = vec4(clamp(raw * u_brightness, 0.0, 1.0), 1.0);
      return;
    }

    // 1. Multi-radius local average and dark-channel haze estimate
    vec2 r1 = u_texelSize * 3.0;
    vec2 r2 = u_texelSize * 9.0;
    vec2 r3 = u_texelSize * 18.0;

    vec3 n1 = texture2D(u_tex, clamp(uv + vec2(r1.x, 0.0), 0.0, 1.0)).rgb;
    vec3 n2 = texture2D(u_tex, clamp(uv - vec2(r1.x, 0.0), 0.0, 1.0)).rgb;
    vec3 n3 = texture2D(u_tex, clamp(uv + vec2(0.0, r1.y), 0.0, 1.0)).rgb;
    vec3 n4 = texture2D(u_tex, clamp(uv - vec2(0.0, r1.y), 0.0, 1.0)).rgb;

    vec3 m1 = texture2D(u_tex, clamp(uv + vec2(r2.x, r2.y), 0.0, 1.0)).rgb;
    vec3 m2 = texture2D(u_tex, clamp(uv + vec2(-r2.x, r2.y), 0.0, 1.0)).rgb;
    vec3 m3 = texture2D(u_tex, clamp(uv + vec2(r2.x, -r2.y), 0.0, 1.0)).rgb;
    vec3 m4 = texture2D(u_tex, clamp(uv + vec2(-r2.x, -r2.y), 0.0, 1.0)).rgb;

    vec3 far1 = texture2D(u_tex, clamp(uv + vec2(r3.x, 0.0), 0.0, 1.0)).rgb;
    vec3 far2 = texture2D(u_tex, clamp(uv - vec2(r3.x, 0.0), 0.0, 1.0)).rgb;
    vec3 far3 = texture2D(u_tex, clamp(uv + vec2(0.0, r3.y), 0.0, 1.0)).rgb;
    vec3 far4 = texture2D(u_tex, clamp(uv - vec2(0.0, r3.y), 0.0, 1.0)).rgb;

    vec3 blurNear = (n1 + n2 + n3 + n4 + raw) * 0.2;
    vec3 blurMid = (m1 + m2 + m3 + m4) * 0.25;
    vec3 blurWide = (far1 + far2 + far3 + far4 + blurMid) * 0.2;

    float darkLocal = min(
      minChannel(raw),
      min(min(minChannel(n1), minChannel(n2)), min(minChannel(n3), minChannel(n4)))
    );
    float darkMid = min(
      min(minChannel(m1), minChannel(m2)),
      min(minChannel(m3), minChannel(m4))
    );
    float hazeDark = mix(darkLocal, darkMid, 0.55);

    // Estimate atmospheric airlight color (cooler grey-white in day fog, softer muted grey-amber at night)
    float localLum = luma(blurWide);
    vec3 airlight = mix(vec3(0.86, 0.89, 0.92), vec3(0.32, 0.30, 0.27), u_isNightScene);

    // 2. Dark Channel Prior atmospheric scattering inversion
    float airLum = max(luma(airlight), 0.2);
    float normDark = clamp(hazeDark / airLum, 0.0, 0.98);
    float transmission = 1.0 - (u_dehaze * 0.86) * normDark;
    transmission = max(transmission, mix(0.28, 0.42, u_isNightScene));

    vec3 dehazed = (raw - airlight * (1.0 - transmission)) / transmission;
    dehazed = mix(raw, clamp(dehazed, 0.0, 1.15), u_dehaze);

    // Gentle S-curve clarity & fog veil subtraction on mid-bright greys
    float dLum = luma(dehazed);
    vec3 localDetail = (raw - blurMid) * 1.15 + (raw - blurNear) * 0.65;
    vec3 enhanced = dehazed + localDetail * (u_contrast * 1.65);

    // Global adaptive contrast pivot around road mid-tone
    float pivot = mix(0.46, 0.26, u_isNightScene);
    float cBoost = 1.0 + u_contrast * 0.45;
    enhanced = (enhanced - pivot) * cBoost + pivot;

    // 3. Low-light shadow gamma lift (preserves dark road detail without washing haze back in)
    enhanced = max(enhanced, vec3(0.0));
    if (u_shadowLift > 0.001) {
      float gamma = mix(1.0, 0.58, u_shadowLift);
      vec3 lifted = pow(enhanced + vec3(0.0001), vec3(gamma));
      // Apply stronger lift on darker pixels so sky doesn't clip
      float shadowMask = 1.0 - smoothstep(0.08, 0.72, localLum);
      enhanced = mix(enhanced, lifted, shadowMask * 0.85 + 0.15);
    }

    // 4. Glare protection / soft headlight & brake light highlight roll-off
    if (u_glareControl > 0.001) {
      float lumNow = luma(enhanced);
      float excess = max(lumNow - 0.58, 0.0);
      float compress = 1.0 / (1.0 + excess * u_glareControl * 3.8);
      enhanced = mix(enhanced, enhanced * compress + vec3(0.03) * (1.0 - compress), u_glareControl * 0.65);
    }

    // 5. Color restoration (boost desaturated foggy colors without oversaturating glare)
    float outLum = luma(enhanced);
    float satFactor = mix(0.45, 1.58, u_saturation);
    // Keep near-black and blown-out highlights cleaner
    float satMask = smoothstep(0.02, 0.15, outLum) * (1.0 - smoothstep(0.85, 1.05, outLum) * 0.5);
    enhanced = mix(vec3(outLum), enhanced, mix(1.0, satFactor, satMask));

    // Preserve red brake light visibility in dense fog
    float redness = max(raw.r - max(raw.g, raw.b), 0.0);
    if (redness > 0.08 && u_dehaze > 0.1) {
      enhanced += vec3(0.45, -0.05, -0.05) * redness * u_dehaze * 1.1;
    }

    // 6. Optional Sobel gradient amber edge highlighting (lanes, curbs, cars)
    if (u_edgeAssist > 0.01) {
      vec2 t = u_texelSize * 1.35;
      float tl = luma(texture2D(u_tex, clamp(uv + vec2(-t.x, -t.y), 0.0, 1.0)).rgb);
      float tc = luma(texture2D(u_tex, clamp(uv + vec2(0.0, -t.y), 0.0, 1.0)).rgb);
      float tr = luma(texture2D(u_tex, clamp(uv + vec2(t.x, -t.y), 0.0, 1.0)).rgb);
      float ml = luma(texture2D(u_tex, clamp(uv + vec2(-t.x, 0.0), 0.0, 1.0)).rgb);
      float mr = luma(texture2D(u_tex, clamp(uv + vec2(t.x, 0.0), 0.0, 1.0)).rgb);
      float bl = luma(texture2D(u_tex, clamp(uv + vec2(-t.x, t.y), 0.0, 1.0)).rgb);
      float bc = luma(texture2D(u_tex, clamp(uv + vec2(0.0, t.y), 0.0, 1.0)).rgb);
      float br = luma(texture2D(u_tex, clamp(uv + vec2(t.x, t.y), 0.0, 1.0)).rgb);

      float gx = -tl - 2.0 * ml - bl + tr + 2.0 * mr + br;
      float gy = -tl - 2.0 * tc - tr + bl + 2.0 * bc + br;
      float grad = sqrt(gx * gx + gy * gy);
      float edgeMask = smoothstep(0.08, 0.38, grad);
      // Warm amber road-vision contour color
      vec3 edgeColor = mix(vec3(0.96, 0.62, 0.04), vec3(1.0, 0.92, 0.7), edgeMask);
      enhanced = mix(enhanced, enhanced * 0.72 + edgeColor * 0.85, edgeMask * u_edgeAssist * 0.9);
    }

    // 7. Real-time Night Vision rendering modes (IR Mono / Phosphor Green / Thermal)
    if (u_nightVision > 0.5) {
      float nvLum = luma(enhanced);
      // Adaptive dark-scene amplification curve without blowing out headlights
      float gainBoost = mix(1.25, 2.75, u_nvGain);
      float amp = pow(clamp(nvLum * gainBoost, 0.0, 1.0), mix(0.95, 0.68, u_nvGain));
      // Soft knee compression for oncoming headlamps
      amp = amp / (0.85 + 0.15 * amp);
      // Subtle edge sharpening boosts pedestrians, curbs & distant vehicles
      float detailBoost = clamp((luma(raw - blurNear)) * 2.2, -0.18, 0.25);
      float nvVal = clamp(amp + detailBoost * (0.4 + u_nvGain * 0.6), 0.0, 1.0);

      // Gentle optical vignette typical of wide automotive night optics
      vec2 vigUv = v_screenUv - 0.5;
      float vig = 1.0 - dot(vigUv, vigUv) * 0.42;
      nvVal *= clamp(vig, 0.72, 1.0);

      if (u_nightVision < 1.5) {
        // Mode 1: Automotive IR Monochrome (high-contrast cool silver-white with subtle red brake glow preservation)
        vec3 mono = mix(vec3(0.03, 0.04, 0.05), vec3(0.94, 0.97, 1.0), nvVal);
        float redPop = smoothstep(0.14, 0.45, raw.r - max(raw.g, raw.b));
        enhanced = mix(mono, vec3(1.0, 0.22, 0.18), redPop * 0.55);
      } else if (u_nightVision < 2.5) {
        // Mode 2: Classic Emerald Phosphor Night Vision (low-glare cockpit green)
        vec3 low = vec3(0.01, 0.06, 0.025);
        vec3 mid = vec3(0.11, 0.68, 0.28);
        vec3 high = vec3(0.84, 1.0, 0.86);
        vec3 nvg = nvVal < 0.65
          ? mix(low, mid, nvVal / 0.65)
          : mix(mid, high, (nvVal - 0.65) / 0.35);
        enhanced = nvg;
      } else {
        // Mode 3: Thermal Contrast (deep slate-blue shadows → warm amber → white-hot headlights & contours)
        vec3 c0 = vec3(0.04, 0.07, 0.18);
        vec3 c1 = vec3(0.28, 0.18, 0.48);
        vec3 c2 = vec3(0.92, 0.48, 0.08);
        vec3 c3 = vec3(1.0, 0.96, 0.82);
        vec3 therm = nvVal < 0.35
          ? mix(c0, c1, nvVal / 0.35)
          : nvVal < 0.72
            ? mix(c1, c2, (nvVal - 0.35) / 0.37)
            : mix(c2, c3, (nvVal - 0.72) / 0.28);
        enhanced = therm;
      }
    }

    // Apply cockpit software brightness dimmer
    enhanced *= u_brightness;

    // Tiny subtle blend of dLum guard to avoid NaN
    if (dLum < -10.0) {
      enhanced = raw;
    }

    gl_FragColor = vec4(clamp(enhanced, 0.0, 1.0), 1.0);
  }
`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error('Shader compile error:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function AntiFogCanvas({
  source,
  params,
  splitEnabled,
  splitPos,
  onSplitPosChange,
  mirror,
  showGuides,
  guideMode = 'forward',
  zoom = 1.0,
  panY = 0.0,
  onSourceError,
  onSwitchToDemo,
  onOpenSources,
  onFpsUpdate,
  onLiveStreamReady,
  onCanvasTap,
  roundedFrame = false,
  compact = false,
  ref,
}: AntiFogCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mediaReadyRef = useRef(false);
  const draggingSplitRef = useRef(false);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  // Store latest mutable parameters in refs so the RAF loop runs uninterrupted at 60fps
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const splitEnabledRef = useRef(splitEnabled);
  splitEnabledRef.current = splitEnabled;
  const splitPosRef = useRef(splitPos);
  splitPosRef.current = splitPos;
  const mirrorRef = useRef(mirror);
  mirrorRef.current = mirror;
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const panYRef = useRef(panY);
  panYRef.current = panY;
  const sourceTypeRef = useRef(source.type);
  sourceTypeRef.current = source.type;
  const onFpsUpdateRef = useRef(onFpsUpdate);
  onFpsUpdateRef.current = onFpsUpdate;
  const onLiveStreamReadyRef = useRef(onLiveStreamReady);
  onLiveStreamReadyRef.current = onLiveStreamReady;

  useImperativeHandle(ref, () => ({
    captureSnapshot: () => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      try {
        return canvas.toDataURL('image/png');
      } catch {
        return null;
      }
    },
    getStream: () => {
      const canvas = canvasRef.current;
      if (!canvas || typeof canvas.captureStream !== 'function') return null;
      try {
        return canvas.captureStream(30);
      } catch {
        return null;
      }
    },
  }));

  const stopActiveStream = useCallback((): boolean => {
    let hadLiveStream = false;
    if (streamRef.current) {
      hadLiveStream = true;
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      streamRef.current = null;
    }
    const video = videoRef.current;
    if (video) {
      try {
        video.pause();
      } catch {
        // Ignore pause errors
      }
      video.onloadedmetadata = null;
      video.onloadeddata = null;
      video.oncanplay = null;
      video.onerror = null;
      if (video.srcObject) {
        video.srcObject = null;
      }
      if (video.hasAttribute('src')) {
        video.removeAttribute('src');
        video.load();
      }
    }
    return hadLiveStream;
  }, []);

  // Load media source whenever `source` or `retryKey` changes
  useEffect(() => {
    let cancelled = false;
    mediaReadyRef.current = false;
    setErrorMsg(null);
    onSourceError?.(null);

    if (source.type === 'embed') {
      stopActiveStream();
      setLoading(false);
      return;
    }

    setLoading(true);
    const hadLiveStream = stopActiveStream();

    const isStaticImage =
      source.type === 'demo-day' ||
      source.type === 'demo-night' ||
      source.type === 'demo-rear' ||
      source.type === 'demo-side' ||
      source.type === 'photo';

    if (isStaticImage) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (cancelled) return;
        imageRef.current = img;
        mediaReadyRef.current = true;
        setLoading(false);
      };
      img.onerror = () => {
        if (cancelled) return;
        const msg =
          source.type === 'photo'
            ? 'Unable to load that image file. Try a JPG, PNG, or WebP photo.'
            : 'Unable to load the demo camera scene.';
        setErrorMsg(msg);
        onSourceError?.(msg);
        setLoading(false);
      };
      img.src =
        source.type === 'photo' && source.fileUrl
          ? source.fileUrl
          : source.type === 'demo-night'
            ? DEMO_SCENES.night.src
            : source.type === 'demo-rear'
              ? DEMO_SCENES.rear.src
              : source.type === 'demo-side'
                ? DEMO_SCENES.side.src
                : DEMO_SCENES.day.src;
      return () => {
        cancelled = true;
      };
    }

    const video = videoRef.current;
    if (!video) {
      setLoading(false);
      return;
    }
    video.playsInline = true;
    video.muted = true;
    video.defaultMuted = true;
    video.autoplay = true;
    video.setAttribute('playsinline', 'true');
    video.setAttribute('webkit-playsinline', 'true');
    video.setAttribute('muted', 'true');

    const markVideoReady = () => {
      if (cancelled || mediaReadyRef.current) return;
      if (video.videoWidth > 0 && video.readyState >= 2) {
        mediaReadyRef.current = true;
        setLoading(false);
        if (source.type === 'camera' || source.type === 'screen') {
          onLiveStreamReadyRef.current?.(source.type);
        }
      }
    };

    if (source.type === 'camera') {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        const msg = formatCameraError(null);
        setErrorMsg(msg);
        onSourceError?.(msg);
        setLoading(false);
        return;
      }

      let fallbackTimer: number | null = null;

      openCameraStream(
        {
          deviceId: source.deviceId,
          facingMode: source.facingMode,
        },
        hadLiveStream
      )
        .then((stream) => {
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          streamRef.current = stream;
          video.srcObject = stream;

          video.onloadedmetadata = () => {
            if (cancelled) return;
            void video.play().catch(() => {
              // Autoplay fallback handled by muted+playsInline attributes
            });
            markVideoReady();
          };
          video.onloadeddata = markVideoReady;
          video.oncanplay = markVideoReady;

          void video.play().then(markVideoReady).catch(() => {
            // Some mobile browsers defer play until metadata arrives
          });

          // Safety check in case mobile WebKit delays firing loadeddata after track begins
          fallbackTimer = window.setInterval(() => {
            if (cancelled) {
              if (fallbackTimer) window.clearInterval(fallbackTimer);
              return;
            }
            if (video.videoWidth > 0 && video.readyState >= 2) {
              markVideoReady();
              if (fallbackTimer) {
                window.clearInterval(fallbackTimer);
                fallbackTimer = null;
              }
            }
          }, 150);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          const message = formatCameraError(err);
          setErrorMsg(message);
          onSourceError?.(message);
          setLoading(false);
        });

      return () => {
        cancelled = true;
        if (fallbackTimer) window.clearInterval(fallbackTimer);
        stopActiveStream();
      };
    }

    if (source.type === 'screen') {
      if (!navigator.mediaDevices || !('getDisplayMedia' in navigator.mediaDevices)) {
        const msg =
          'Screen / capture window sharing is not supported in this browser. Use a desktop Chromium browser, Safari, or select a camera option.';
        setErrorMsg(msg);
        onSourceError?.(msg);
        setLoading(false);
        return;
      }

      navigator.mediaDevices
        .getDisplayMedia({
          video: {frameRate: {ideal: 30, max: 60}},
          audio: false,
        })
        .then((stream) => {
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          const track = stream.getVideoTracks()[0];
          if (track) {
            track.addEventListener('ended', () => {
              if (!cancelled) onSwitchToDemo?.();
            });
          }
          streamRef.current = stream;
          video.srcObject = stream;
          video.onloadeddata = () => {
            if (cancelled || mediaReadyRef.current) return;
            mediaReadyRef.current = true;
            setLoading(false);
            onLiveStreamReadyRef.current?.('screen');
          };
          void video.play().catch(() => {
            // Autoplay fallback
          });
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          const message =
            err instanceof Error && err.name === 'NotAllowedError'
              ? 'Screen capture was cancelled. Choose a window, tab, or camera source to continue.'
              : 'Unable to start screen capture on this device.';
          setErrorMsg(message);
          onSourceError?.(message);
          setLoading(false);
        });

      return () => {
        cancelled = true;
        stopActiveStream();
      };
    }

    if (source.type === 'file' && source.fileUrl) {
      video.crossOrigin = 'anonymous';
      video.loop = true;
      video.src = source.fileUrl;
      video.onloadeddata = () => {
        if (cancelled) return;
        mediaReadyRef.current = true;
        setLoading(false);
      };
      video.onerror = () => {
        if (cancelled) return;
        const msg = 'Could not decode that video file. Try an MP4, WebM, or MOV clip.';
        setErrorMsg(msg);
        onSourceError?.(msg);
        setLoading(false);
      };
      void video.play().catch(() => {
        if (!cancelled) {
          mediaReadyRef.current = true;
          setLoading(false);
        }
      });

      return () => {
        cancelled = true;
        stopActiveStream();
      };
    }

    if (source.type === 'url' && source.url) {
      video.crossOrigin = 'anonymous';
      video.loop = true;
      video.src = source.url;
      video.onloadeddata = () => {
        if (cancelled) return;
        mediaReadyRef.current = true;
        setLoading(false);
      };
      video.onerror = () => {
        if (cancelled) return;
        const msg =
          'Stream blocked by CORS or unsupported format. Use a direct MP4/WebM/HLS stream with CORS headers for live anti-fog processing, or open the link in Embed View.';
        setErrorMsg(msg);
        onSourceError?.(msg);
        setLoading(false);
      };
      void video.play().catch(() => {
        // Ignore promise error until metadata loads
      });

      return () => {
        cancelled = true;
        stopActiveStream();
      };
    }

    setLoading(false);
    return () => {
      cancelled = true;
    };
  }, [source, retryKey, stopActiveStream, onSourceError, onSwitchToDemo]);

  // WebGL real-time rendering loop
  useEffect(() => {
    if (source.type === 'embed') return;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const gl = canvas.getContext('webgl', {
      preserveDrawingBuffer: true,
      antialias: false,
      powerPreference: 'high-performance',
    });

    if (!gl) {
      setWebglFailed(true);
      return;
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) {
      setWebglFailed(true);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      setWebglFailed(true);
      return;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      setWebglFailed(true);
      return;
    }

    gl.useProgram(program);

    // Full-screen quad
    const quad = new Float32Array([
      -1, -1, 0, 0,
       1, -1, 1, 0,
      -1,  1, 0, 1,
       1,  1, 1, 1,
    ]);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);

    const aPos = gl.getAttribLocation(program, 'a_pos');
    const aUv = gl.getAttribLocation(program, 'a_uv');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(aUv);
    gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 16, 8);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

    const locs = {
      uvScale: gl.getUniformLocation(program, 'u_uvScale'),
      uvOffset: gl.getUniformLocation(program, 'u_uvOffset'),
      mirror: gl.getUniformLocation(program, 'u_mirror'),
      texelSize: gl.getUniformLocation(program, 'u_texelSize'),
      dehaze: gl.getUniformLocation(program, 'u_dehaze'),
      contrast: gl.getUniformLocation(program, 'u_contrast'),
      shadowLift: gl.getUniformLocation(program, 'u_shadowLift'),
      edgeAssist: gl.getUniformLocation(program, 'u_edgeAssist'),
      glareControl: gl.getUniformLocation(program, 'u_glareControl'),
      saturation: gl.getUniformLocation(program, 'u_saturation'),
      brightness: gl.getUniformLocation(program, 'u_brightness'),
      splitEnabled: gl.getUniformLocation(program, 'u_splitEnabled'),
      split: gl.getUniformLocation(program, 'u_split'),
      isNightScene: gl.getUniformLocation(program, 'u_isNightScene'),
      nightVision: gl.getUniformLocation(program, 'u_nightVision'),
      nvGain: gl.getUniformLocation(program, 'u_nvGain'),
    };

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.round(rect.width * dpr));
      const targetH = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    let rafId = 0;
    let uploadedStaticImage: HTMLImageElement | null = null;
    let frames = 0;
    let lastFpsTime = performance.now();

    const render = () => {
      rafId = requestAnimationFrame(render);
      if (!mediaReadyRef.current) return;

      const sType = sourceTypeRef.current;
      let mediaW = 1280;
      let mediaH = 720;

      const isStaticImage =
        sType === 'demo-day' ||
        sType === 'demo-night' ||
        sType === 'demo-rear' ||
        sType === 'demo-side' ||
        sType === 'photo';

      if (isStaticImage) {
        const img = imageRef.current;
        if (!img || !img.complete || img.naturalWidth === 0) return;
        mediaW = img.naturalWidth;
        mediaH = img.naturalHeight;
        if (uploadedStaticImage !== img) {
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
          uploadedStaticImage = img;
        }
      } else {
        const video = videoRef.current;
        if (!video || video.readyState < 2 || video.videoWidth === 0) return;
        mediaW = video.videoWidth;
        mediaH = video.videoHeight;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        try {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
        } catch {
          return;
        }
        uploadedStaticImage = null;
      }

      // Compute aspect-preserving cover UVs + optional camera zoom/vertical pan (e.g. Hitch / Curb)
      const canvasAspect = canvas.width / Math.max(1, canvas.height);
      const mediaAspect = mediaW / Math.max(1, mediaH);
      let scaleX = 1;
      let scaleY = 1;
      if (canvasAspect > mediaAspect) {
        scaleY = mediaAspect / canvasAspect;
      } else {
        scaleX = canvasAspect / mediaAspect;
      }
      const z = Math.max(1.0, zoomRef.current);
      scaleX /= z;
      scaleY /= z;
      const offsetX = (1 - scaleX) * 0.5;
      const rawOffsetY = (1 - scaleY) * 0.5 + panYRef.current;
      const offsetY = Math.max(0, Math.min(1 - scaleY, rawOffsetY));

      const p = paramsRef.current;
      gl.uniform2f(locs.uvScale, scaleX, scaleY);
      gl.uniform2f(locs.uvOffset, offsetX, offsetY);
      gl.uniform1f(locs.mirror, mirrorRef.current ? 1.0 : 0.0);
      gl.uniform2f(locs.texelSize, 1.0 / Math.max(320, mediaW), 1.0 / Math.max(240, mediaH));
      gl.uniform1f(locs.dehaze, p.dehaze);
      gl.uniform1f(locs.contrast, p.contrast);
      gl.uniform1f(locs.shadowLift, p.shadowLift);
      gl.uniform1f(locs.edgeAssist, p.edgeAssist);
      gl.uniform1f(locs.glareControl, p.glareControl);
      gl.uniform1f(locs.saturation, p.saturation);
      gl.uniform1f(locs.brightness, p.brightness);
      gl.uniform1f(locs.splitEnabled, splitEnabledRef.current ? 1.0 : 0.0);
      gl.uniform1f(locs.split, splitPosRef.current);
      gl.uniform1f(locs.isNightScene, sType === 'demo-night' || sType === 'demo-rear' ? 1.0 : 0.0);
      const nvCode =
        p.nightVision === 'ir-mono'
          ? 1.0
          : p.nightVision === 'emerald'
            ? 2.0
            : p.nightVision === 'thermal'
              ? 3.0
              : 0.0;
      gl.uniform1f(locs.nightVision, nvCode);
      gl.uniform1f(locs.nvGain, p.nightVisionGain ?? 0.55);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      frames += 1;
      const now = performance.now();
      if (now - lastFpsTime >= 1000) {
        onFpsUpdateRef.current?.(Math.round((frames * 1000) / (now - lastFpsTime)));
        frames = 0;
        lastFpsTime = now;
      }
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      gl.deleteTexture(tex);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [source.type]);

  // 2D fallback rendering if WebGL is unavailable
  useEffect(() => {
    if (!webglFailed || source.type === 'embed') return;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const render2D = () => {
      rafId = requestAnimationFrame(render2D);
      if (!mediaReadyRef.current) return;
      const rect = container.getBoundingClientRect();
      if (canvas.width !== Math.round(rect.width) || canvas.height !== Math.round(rect.height)) {
        canvas.width = Math.max(1, Math.round(rect.width));
        canvas.height = Math.max(1, Math.round(rect.height));
      }
      const media =
        source.type === 'demo-day' ||
        source.type === 'demo-night' ||
        source.type === 'demo-rear' ||
        source.type === 'demo-side' ||
        source.type === 'photo'
          ? imageRef.current
          : videoRef.current;
      if (!media) return;

      const p = paramsRef.current;
      const contrastPct = Math.round((1 + p.dehaze * 0.45 + p.contrast * 0.4) * 100);
      const brightPct = Math.round((p.brightness + p.shadowLift * 0.18) * 100);
      const satPct = Math.round((0.5 + p.saturation) * 100);
      ctx.save();
      ctx.filter = `contrast(${contrastPct}%) brightness(${brightPct}%) saturate(${satPct}%)`;
      if (mirrorRef.current) {
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(media, 0, 0, canvas.width, canvas.height);
      ctx.restore();
    };
    rafId = requestAnimationFrame(render2D);
    return () => cancelAnimationFrame(rafId);
  }, [webglFailed, source.type]);

  // Pointer drag logic for Before/After split slider
  const updateSplitFromClientX = useCallback(
    (clientX: number) => {
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const clamped = Math.max(0.06, Math.min(0.94, (clientX - rect.left) / rect.width));
      onSplitPosChange(clamped);
    },
    [onSplitPosChange]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!splitEnabled || source.type === 'embed') return;
    draggingSplitRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateSplitFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingSplitRef.current || !splitEnabled) return;
    updateSplitFromClientX(e.clientX);
  };

  const handlePointerUp = () => {
    draggingSplitRef.current = false;
  };

  // Embed view for external web camera links
  if (source.type === 'embed' && source.url) {
    return (
      <div
        ref={containerRef}
        className={`relative h-full w-full overflow-hidden bg-[#040B16] ${
          roundedFrame
            ? 'rounded-2xl border border-white/25 shadow-[0_12px_40px_rgba(2,10,24,0.5)] dark:border-sky-200/22'
            : ''
        }`}
      >
        <iframe
          src={source.url}
          title={source.label}
          className="h-full w-full border-0"
          allow="camera; microphone; autoplay; fullscreen; picture-in-picture"
          allowFullScreen
          referrerPolicy="no-referrer"
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#040B16]/88 via-[#040B16]/40 to-transparent px-5 pb-4 pt-10">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-sky-50/90">
            <span>
              Embedded player · If blocked by site policy, open directly or switch to live camera
            </span>
            <a
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
              className="pointer-events-auto font-medium text-sky-300 underline underline-offset-4 hover:text-sky-200"
            >
              Open in Browser Tab
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onClick={() => {
        if (!splitEnabled) onCanvasTap?.();
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`relative h-full w-full select-none overflow-hidden bg-[#040B16] ${
        splitEnabled ? 'cursor-ew-resize touch-none' : 'cursor-pointer'
      } ${
        roundedFrame
          ? 'rounded-2xl border border-white/25 shadow-[0_12px_40px_rgba(2,10,24,0.5)] dark:border-sky-200/22'
          : ''
      }`}
    >
      {/* Hidden mounted video element required for reliable iOS Safari & Android WebView camera decoding */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className="pointer-events-none fixed left-0 top-0 h-px w-px opacity-0"
        aria-hidden="true"
      />
      <canvas
        ref={canvasRef}
        className="block h-full w-full"
        aria-label="Real-time anti-fog camera feed"
      />

      {/* Crisp automotive distance / reverse / hitch guide overlays */}
      {showGuides && guideMode !== 'none' && !errorMsg && (
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox="0 0 1000 562"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {guideMode === 'forward' && (
            <>
              <path
                d="M 190 562 L 410 345"
                stroke="rgba(125, 211, 252, 0.8)"
                strokeWidth="3"
                fill="none"
                strokeLinecap="round"
              />
              <path
                d="M 810 562 L 590 345"
                stroke="rgba(125, 211, 252, 0.8)"
                strokeWidth="3"
                fill="none"
                strokeLinecap="round"
              />
              <line x1="252" y1="500" x2="748" y2="500" stroke="rgba(239, 68, 68, 0.65)" strokeWidth="2.5" strokeDasharray="10 8" />
              <line x1="322" y1="432" x2="678" y2="432" stroke="rgba(125, 211, 252, 0.72)" strokeWidth="2" strokeDasharray="10 8" />
              <line x1="382" y1="372" x2="618" y2="372" stroke="rgba(224, 242, 254, 0.6)" strokeWidth="1.5" strokeDasharray="8 8" />
              <line x1="500" y1="528" x2="500" y2="554" stroke="rgba(224, 242, 254, 0.6)" strokeWidth="2" />
            </>
          )}

          {guideMode === 'reverse' && (
            <>
              {/* OEM Reverse Backup Parking Rails: Red (close), Amber (mid), Green (far) */}
              <path d="M 160 558 L 245 480" stroke="#ef4444" strokeWidth="5" fill="none" strokeLinecap="round" opacity="0.9" />
              <path d="M 840 558 L 755 480" stroke="#ef4444" strokeWidth="5" fill="none" strokeLinecap="round" opacity="0.9" />
              <line x1="245" y1="480" x2="755" y2="480" stroke="#ef4444" strokeWidth="3.5" strokeDasharray="16 10" opacity="0.9" />

              <path d="M 245 480 L 325 405" stroke="#f59e0b" strokeWidth="4.5" fill="none" strokeLinecap="round" opacity="0.9" />
              <path d="M 755 480 L 675 405" stroke="#f59e0b" strokeWidth="4.5" fill="none" strokeLinecap="round" opacity="0.9" />
              <line x1="325" y1="405" x2="675" y2="405" stroke="#f59e0b" strokeWidth="3" strokeDasharray="14 10" opacity="0.88" />

              <path d="M 325 405 L 395 338" stroke="#10b981" strokeWidth="4" fill="none" strokeLinecap="round" opacity="0.85" />
              <path d="M 675 405 L 605 338" stroke="#10b981" strokeWidth="4" fill="none" strokeLinecap="round" opacity="0.85" />
              <line x1="395" y1="338" x2="605" y2="338" stroke="#10b981" strokeWidth="2.5" strokeDasharray="12 8" opacity="0.82" />

              {/* Centerline reference */}
              <line x1="500" y1="338" x2="500" y2="545" stroke="rgba(255,255,255,0.45)" strokeWidth="2" strokeDasharray="8 10" />
              {!compact && (
                <>
                  <text x="768" y="485" fill="#fca5a5" fontSize="14" fontWeight="600" fontFamily="monospace">0.5m</text>
                  <text x="688" y="410" fill="#fde68a" fontSize="14" fontWeight="600" fontFamily="monospace">1.5m</text>
                  <text x="618" y="343" fill="#6ee7b7" fontSize="14" fontWeight="600" fontFamily="monospace">3.0m</text>
                </>
              )}
            </>
          )}

          {guideMode === 'hitch' && (
            <>
              {/* Precision Tow / Hitch Alignment Crosshair */}
              <line x1="500" y1="120" x2="500" y2="540" stroke="rgba(125, 211, 252, 0.9)" strokeWidth="3" strokeDasharray="12 8" />
              <line x1="340" y1="430" x2="660" y2="430" stroke="rgba(125, 211, 252, 0.8)" strokeWidth="2.5" />
              <circle cx="500" cy="430" r="24" stroke="#7dd3fc" strokeWidth="3" fill="none" />
              <circle cx="500" cy="430" r="5" fill="#ef4444" />
              <path d="M 380 540 L 465 360" stroke="rgba(224,242,254,0.55)" strokeWidth="2" fill="none" />
              <path d="M 620 540 L 535 360" stroke="rgba(224,242,254,0.55)" strokeWidth="2" fill="none" />
            </>
          )}
        </svg>
      )}

      {/* Split compare vertical handle */}
      {splitEnabled && !compact && !errorMsg && (
        <div
          className="pointer-events-none absolute inset-y-0 z-20"
          style={{left: `${splitPos * 100}%`}}
        >
          <div className="h-full w-0.5 -translate-x-1/2 bg-gradient-to-b from-sky-200 via-white to-sky-300 shadow-[0_0_12px_rgba(125,211,252,0.9)]" />
          <div className="absolute left-0 top-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/80 bg-[#0A2547]/72 text-white shadow-[0_0_20px_rgba(125,211,252,0.65)] backdrop-blur-md">
            <ChevronsLeftRight className="h-5 w-5" />
          </div>
          <div className="absolute right-3 top-16 flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/25 bg-[#08172B]/72 px-2.5 py-1 text-[11px] font-semibold tracking-wider text-slate-100 backdrop-blur-md sm:top-20">
            <CloudFog className="h-3.5 w-3.5 text-slate-300" />
            <span>FOGGY</span>
          </div>
          <div className="absolute left-3 top-16 flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-sky-300/80 bg-gradient-to-r from-[#2A85C8]/88 to-[#124B7C]/88 px-2.5 py-1 text-[11px] font-semibold tracking-wider text-white shadow-[0_0_16px_rgba(56,189,248,0.45)] backdrop-blur-md sm:top-20">
            <Sparkles className="h-3.5 w-3.5 text-sky-200" />
            <span>CLEAR</span>
          </div>
        </div>
      )}

      {/* Loading overlay */}
      {loading && !errorMsg && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#040B16]/85 px-6 text-center text-white backdrop-blur-xl">
          <RefreshCw className="mb-3 h-7 w-7 animate-spin text-sky-300" />
          <p className="text-sm font-medium text-sky-50/90">Initializing camera stream…</p>
        </div>
      )}

      {/* Error recovery overlay */}
      {errorMsg && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#040B16]/90 px-6 text-center text-white backdrop-blur-xl">
          <div className="flex max-w-md flex-col items-center">
            <AlertCircle className="mb-4 h-10 w-10 text-sky-300" />
            <h2 className="font-display text-2xl font-semibold tracking-wide text-white">
              Camera Feed Unavailable
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-sky-100/75">{errorMsg}</p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {(source.type === 'camera' || source.type === 'screen') && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setRetryKey((k) => k + 1);
                  }}
                  className="flex min-h-[48px] items-center gap-2 whitespace-nowrap rounded-xl border border-white/90 bg-gradient-to-b from-white to-[#DCEEFF] px-5 py-3 text-sm font-bold text-[#0A2547] shadow-[0_0_24px_rgba(125,211,252,0.42)] transition-all hover:to-[#EBF6FF]"
                >
                  <RefreshCw className="h-4 w-4" />
                  Retry Camera
                </button>
              )}
              {onSwitchToDemo && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSwitchToDemo();
                  }}
                  className="min-h-[48px] whitespace-nowrap rounded-xl border border-sky-200/25 bg-white/[0.08] px-5 py-3 text-sm font-medium text-sky-50 backdrop-blur-md transition-colors hover:bg-white/[0.15]"
                >
                  Use Demo Fog Feed
                </button>
              )}
              {onOpenSources && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenSources();
                  }}
                  className="flex min-h-[48px] items-center gap-2 whitespace-nowrap rounded-xl border border-sky-200/25 bg-white/[0.08] px-5 py-3 text-sm font-medium text-sky-50 backdrop-blur-md transition-colors hover:bg-white/[0.15]"
                >
                  <Camera className="h-4 w-4" />
                  Change Source
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
