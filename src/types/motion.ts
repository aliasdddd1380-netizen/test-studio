export type ViewMode = "scroll" | "studio" | "export" | "video";

export type TriggerMode = "scroll" | "click" | "hover" | "loop";

export type ClickEffect =
  | "zoom-burst"
  | "tilt-3d"
  | "aperture-reveal"
  | "steam-lift"
  | "focus-pull"
  | "ripple-settle";

export type EasingPresetId =
  | "velvet-pour"
  | "ease-out-expo"
  | "spring-settle"
  | "ease-in-out"
  | "crisp-snap"
  | "linear"
  | "custom";

export interface CubicBezier {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface TransformState {
  opacity: number; // 0..1
  x: number; // px offset -160..160
  y: number; // px offset -160..160
  scale: number; // 0.6..1.6
  rotate: number; // deg -25..25
  blur: number; // px 0..18
  brightness: number; // 0.5..1.4
  clipInset: number; // % 0..45 (vertical aperture reveal)
}

export interface OverlayCopy {
  kicker: string;
  headline: string;
  note: string;
  origin: string;
  tasting: string;
  temperature: string;
  align: "left" | "center" | "right";
  scrimOpacity: number; // 0.15..0.85
  showSteam: boolean;
}

export interface MotionLayerVisibility {
  image: boolean;
  scrim: boolean;
  kicker: boolean;
  headline: boolean;
  note: boolean;
  steam: boolean;
}

export type SelectedLayer = "image" | "headline" | "kicker" | "note" | "steam";

export interface MotionFrame {
  id: string;
  index: number;
  name: string;
  imageUrl: string;
  imageAlt: string;
  trigger: TriggerMode;
  clickEffect: ClickEffect;
  durationMs: number; // 300..4000
  delayMs: number; // 0..1200
  parallaxDepth: number; // 0..100
  scrollStart: number; // 0..100 %
  scrollEnd: number; // 0..100 %
  easingPreset: EasingPresetId;
  bezier: CubicBezier;
  from: TransformState;
  to: TransformState;
  copy: OverlayCopy;
  layers: MotionLayerVisibility;
}

export interface EasingPreset {
  id: Exclude<EasingPresetId, "custom">;
  label: string;
  description: string;
  bezier: CubicBezier;
}
