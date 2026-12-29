export type CockpitLayout = 'easy' | 'carplay' | 'android-auto' | 'fullscreen';

export type FogPresetId = 'standard' | 'clear' | 'dense' | 'night' | 'edge';

export type SourceType =
  | 'demo-day'
  | 'demo-night'
  | 'demo-rear'
  | 'demo-side'
  | 'camera'
  | 'screen'
  | 'file'
  | 'photo'
  | 'url'
  | 'embed';

export type CameraKind = 'desktop' | 'mobile-rear' | 'mobile-front' | 'device';

export type CarCameraRole =
  | 'front'
  | 'rear'
  | 'left'
  | 'right'
  | 'tow'
  | 'curb'
  | 'cabin'
  | 'quad';

export type GuideMode = 'none' | 'forward' | 'reverse' | 'hitch';

export type NightVisionMode = 'off' | 'ir-mono' | 'emerald' | 'thermal';

export type ThemeMode = 'dark' | 'light';

export interface OpticalParams {
  /** Atmospheric dehaze transmission recovery strength (0..1) */
  dehaze: number;
  /** Local micro-contrast / adaptive clarity boost (0..1) */
  contrast: number;
  /** Low-light shadow gamma lift (0..1) */
  shadowLift: number;
  /** Sobel edge highlight overlay for lanes & vehicles (0..1) */
  edgeAssist: number;
  /** Highlight compression for oncoming headlights/taillights (0..1) */
  glareControl: number;
  /** Color vibrance restoration after haze removal (0..1) */
  saturation: number;
  /** Cockpit software display brightness multiplier (0.45..1.15) */
  brightness: number;
  /** Real-time night vision shader mode */
  nightVision: NightVisionMode;
  /** Night vision amplification gain (0..1) */
  nightVisionGain: number;
}

export interface FogPreset {
  id: FogPresetId;
  label: string;
  shortLabel: string;
  description: string;
  params: OpticalParams;
}

export interface CarCameraSpec {
  id: Exclude<CarCameraRole, 'quad'>;
  label: string;
  shortLabel: string;
  description: string;
  defaultDemo: 'demo-day' | 'demo-night' | 'demo-rear' | 'demo-side';
  defaultMirror: boolean;
  defaultZoom: number;
  defaultPanY: number;
  defaultGuideMode: GuideMode;
  defaultFacingMode: 'user' | 'environment';
}

export interface CameraSourceState {
  type: SourceType;
  label: string;
  deviceId?: string;
  facingMode?: 'user' | 'environment';
  cameraKind?: CameraKind;
  url?: string;
  fileUrl?: string;
  fileName?: string;
}
