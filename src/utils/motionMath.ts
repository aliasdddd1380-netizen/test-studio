import type { CSSProperties } from "react";
import type { CubicBezier, MotionFrame, TransformState } from "../types/motion";

export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Evaluate cubic bezier B(u) on a single axis with endpoints (0,0) and (1,1).
 */
function sampleCurve(p1: number, p2: number, u: number): number {
  const inv = 1 - u;
  return 3 * inv * inv * u * p1 + 3 * inv * u * u * p2 + u * u * u;
}

function sampleCurveDerivative(p1: number, p2: number, u: number): number {
  const inv = 1 - u;
  return 3 * inv * inv * p1 + 6 * inv * u * (p2 - p1) + 3 * u * u * (1 - p2);
}

/**
 * Solve cubic-bezier easing curve y(x) using Newton-Raphson with bisection fallback.
 */
export function evaluateCubicBezier(bezier: CubicBezier, t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;

  const { x1, y1, x2, y2 } = bezier;
  let u = t;

  for (let i = 0; i < 6; i++) {
    const err = sampleCurve(x1, x2, u) - t;
    if (Math.abs(err) < 1e-5) break;
    const deriv = sampleCurveDerivative(x1, x2, u);
    if (Math.abs(deriv) < 1e-6) break;
    u -= err / deriv;
  }

  if (u < 0 || u > 1 || Number.isNaN(u)) {
    let lo = 0;
    let hi = 1;
    u = t;
    for (let i = 0; i < 12; i++) {
      const val = sampleCurve(x1, x2, u);
      if (Math.abs(val - t) < 1e-5) break;
      if (val < t) lo = u;
      else hi = u;
      u = (lo + hi) * 0.5;
    }
  }

  return sampleCurve(y1, y2, clamp(u, 0, 1));
}

export function interpolateTransform(
  from: TransformState,
  to: TransformState,
  easedT: number,
): TransformState {
  return {
    opacity: lerp(from.opacity, to.opacity, easedT),
    x: lerp(from.x, to.x, easedT),
    y: lerp(from.y, to.y, easedT),
    scale: lerp(from.scale, to.scale, easedT),
    rotate: lerp(from.rotate, to.rotate, easedT),
    blur: Math.max(0, lerp(from.blur, to.blur, easedT)),
    brightness: Math.max(0.2, lerp(from.brightness, to.brightness, easedT)),
    clipInset: Math.max(0, lerp(from.clipInset, to.clipInset, easedT)),
  };
}

export function bezierToCss(b: CubicBezier): string {
  return `cubic-bezier(${b.x1.toFixed(2)}, ${b.y1.toFixed(2)}, ${b.x2.toFixed(2)}, ${b.y2.toFixed(2)})`;
}

export function transformToStyle(state: TransformState): CSSProperties {
  return {
    opacity: clamp(state.opacity, 0, 1),
    transform: `translate3d(${state.x.toFixed(1)}px, ${state.y.toFixed(1)}px, 0) scale(${state.scale.toFixed(3)}) rotate(${state.rotate.toFixed(2)}deg)`,
    filter: `blur(${state.blur.toFixed(2)}px) brightness(${state.brightness.toFixed(3)})`,
    clipPath: state.clipInset > 0.05 ? `inset(${state.clipInset.toFixed(1)}% 0% ${state.clipInset.toFixed(1)}% 0%)` : "inset(0% 0% 0% 0%)",
    willChange: "transform, opacity, filter",
  };
}

export function getClickEffectOverlayTransform(
  effect: MotionFrame["clickEffect"],
  pulse: number, // 0..1 animation progress
): CSSProperties {
  if (pulse <= 0 || pulse >= 1) return {};
  const wave = Math.sin(pulse * Math.PI); // 0 -> 1 -> 0

  switch (effect) {
    case "zoom-burst":
      return {
        transform: `scale(${(1 + wave * 0.09).toFixed(3)})`,
        filter: `brightness(${(1 + wave * 0.14).toFixed(3)})`,
      };
    case "tilt-3d":
      return {
        transform: `perspective(1100px) rotateY(${(wave * 7.5).toFixed(2)}deg) rotateX(${(-wave * 3.5).toFixed(2)}deg) scale(${(1 + wave * 0.03).toFixed(3)})`,
      };
    case "aperture-reveal": {
      const inset = (1 - pulse) * 18;
      return {
        clipPath: `inset(${inset.toFixed(1)}% 0% ${inset.toFixed(1)}% 0%)`,
        transform: `scale(${(1 + (1 - pulse) * 0.05).toFixed(3)})`,
      };
    }
    case "steam-lift":
      return {
        transform: `translate3d(0, ${(-wave * 18).toFixed(1)}px, 0) scale(${(1 + wave * 0.04).toFixed(3)})`,
      };
    case "focus-pull":
      return {
        filter: `blur(${((1 - pulse) * 8).toFixed(2)}px) brightness(${(0.9 + pulse * 0.14).toFixed(3)})`,
        transform: `scale(${(1.06 - pulse * 0.06).toFixed(3)})`,
      };
    case "ripple-settle": {
      const damp = Math.exp(-pulse * 3.6) * Math.sin(pulse * Math.PI * 3.2);
      return {
        transform: `scale(${(1 + damp * 0.075).toFixed(3)}) rotate(${(damp * 1.4).toFixed(2)}deg)`,
      };
    }
    default:
      return {};
  }
}

export function generateCssKeyframes(frames: MotionFrame[]): string {
  const blocks = frames.map((f, i) => {
    const slug = `kova-frame-${i + 1}`;
    const ease = bezierToCss(f.bezier);
    const clipFrom =
      f.from.clipInset > 0 ? `inset(${f.from.clipInset}% 0% ${f.from.clipInset}% 0%)` : "inset(0% 0% 0% 0%)";
    const clipTo =
      f.to.clipInset > 0 ? `inset(${f.to.clipInset}% 0% ${f.to.clipInset}% 0%)` : "inset(0% 0% 0% 0%)";

    return `@keyframes ${slug}-in {
  from {
    opacity: ${f.from.opacity.toFixed(2)};
    transform: translate3d(${f.from.x}px, ${f.from.y}px, 0) scale(${f.from.scale.toFixed(2)}) rotate(${f.from.rotate}deg);
    filter: blur(${f.from.blur}px) brightness(${f.from.brightness.toFixed(2)});
    clip-path: ${clipFrom};
  }
  to {
    opacity: ${f.to.opacity.toFixed(2)};
    transform: translate3d(${f.to.x}px, ${f.to.y}px, 0) scale(${f.to.scale.toFixed(2)}) rotate(${f.to.rotate}deg);
    filter: blur(${f.to.blur}px) brightness(${f.to.brightness.toFixed(2)});
    clip-path: ${clipTo};
  }
}

.${slug} {
  /* Trigger: ${f.trigger} | Click effect: ${f.clickEffect} */
  animation: ${slug}-in ${f.durationMs}ms ${ease} ${f.delayMs}ms both;
}`;
  });

  return `/* Kova Motion Studio — Generated CSS Keyframes */\n\n${blocks.join("\n\n")}\n`;
}

export function generateScrollTimelineCss(frames: MotionFrame[]): string {
  const blocks = frames.map((f, i) => {
    const slug = `kova-scroll-${i + 1}`;
    const ease = bezierToCss(f.bezier);
    return `.${slug} {
  view-timeline-name: --frame-${i + 1};
  animation: kova-reveal-${i + 1} linear both;
  animation-timeline: --frame-${i + 1};
  animation-range: entry ${f.scrollStart}% cover ${f.scrollEnd}%;
  animation-timing-function: ${ease};
}

@keyframes kova-reveal-${i + 1} {
  from {
    opacity: ${f.from.opacity.toFixed(2)};
    transform: translate3d(${f.from.x}px, ${f.from.y}px, 0) scale(${f.from.scale.toFixed(2)}) rotate(${f.from.rotate}deg);
    filter: blur(${f.from.blur}px) brightness(${f.from.brightness.toFixed(2)});
  }
  to {
    opacity: ${f.to.opacity.toFixed(2)};
    transform: translate3d(${f.to.x}px, ${f.to.y}px, 0) scale(${f.to.scale.toFixed(2)}) rotate(${f.to.rotate}deg);
    filter: blur(${f.to.blur}px) brightness(${f.to.brightness.toFixed(2)});
  }
}`;
  });

  return `/* Kova Motion Studio — CSS Scroll-Driven Animation Timeline */\n\n${blocks.join("\n\n")}\n`;
}

export function generateFramerMotionCode(frames: MotionFrame[]): string {
  const entries = frames.map((f) => {
    const easeArr = `[${f.bezier.x1.toFixed(2)}, ${f.bezier.y1.toFixed(2)}, ${f.bezier.x2.toFixed(2)}, ${f.bezier.y2.toFixed(2)}]`;
    return `  {
    id: "${f.id}",
    name: "${f.name}",
    trigger: "${f.trigger}",
    clickEffect: "${f.clickEffect}",
    initial: { opacity: ${f.from.opacity.toFixed(2)}, x: ${f.from.x}, y: ${f.from.y}, scale: ${f.from.scale.toFixed(2)}, rotate: ${f.from.rotate} },
    whileInView: { opacity: ${f.to.opacity.toFixed(2)}, x: ${f.to.x}, y: ${f.to.y}, scale: ${f.to.scale.toFixed(2)}, rotate: ${f.to.rotate} },
    transition: { duration: ${(f.durationMs / 1000).toFixed(2)}, delay: ${(f.delayMs / 1000).toFixed(2)}, ease: ${easeArr} },
    scrollRange: [${f.scrollStart}, ${f.scrollEnd}],
  }`;
  });

  return `// Kova Motion Studio — Framer Motion Configuration
import { motion } from "framer-motion";

export const coffeeMotionFrames = [
${entries.join(",\n")}
];

export function CoffeeFrame({ frame, children }: { frame: typeof coffeeMotionFrames[number]; children: React.ReactNode }) {
  return (
    <motion.section
      initial={frame.initial}
      whileInView={frame.whileInView}
      viewport={{ once: false, amount: 0.35 }}
      transition={frame.transition}
      whileTap={{ scale: 0.985 }}
    >
      {children}
    </motion.section>
  );
}
`;
}

export function generateJsonSpec(frames: MotionFrame[]): string {
  return JSON.stringify(
    {
      studio: "Kova Motion Studio",
      totalFrames: frames.length,
      totalDurationMs: frames.reduce((acc, f) => acc + f.durationMs, 0),
      frames: frames.map((f) => ({
        id: f.id,
        name: f.name,
        trigger: f.trigger,
        clickEffect: f.clickEffect,
        durationMs: f.durationMs,
        delayMs: f.delayMs,
        parallaxDepth: f.parallaxDepth,
        scrollRangePct: [f.scrollStart, f.scrollEnd],
        easing: f.easingPreset,
        cubicBezier: f.bezier,
        from: f.from,
        to: f.to,
      })),
    },
    null,
    2,
  );
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

/**
 * Render the configured coffee motion sequence directly onto an HTML5 canvas
 * and encode it as a real downloadable WebM video in the browser.
 */
export async function recordSequenceToWebm(
  frames: MotionFrame[],
  options: {
    fps?: number;
    width?: number;
    height?: number;
    onProgress?: (pct: number, label: string) => void;
  } = {},
): Promise<Blob> {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("MediaRecorder is not supported in this browser.");
  }

  const width = options.width ?? 1280;
  const height = options.height ?? 720;
  const fps = options.fps ?? 30;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to initialize 2D canvas context.");
  }

  options.onProgress?.(4, "Loading coffee photography frames...");
  const images = await Promise.all(frames.map((f) => loadHtmlImage(f.imageUrl)));

  const mimeCandidates = [
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  const selectedMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? "video/webm";

  const stream = canvas.captureStream(fps);
  const recorder = new MediaRecorder(stream, {
    mimeType: selectedMime,
    videoBitsPerSecond: 4_500_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const done = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: "video/webm" }));
    recorder.onerror = () => reject(new Error("WebM recording encountered an error."));
  });

  recorder.start();

  const totalDurationMs = frames.reduce((sum, f) => sum + Math.max(800, f.durationMs), 0);
  let elapsed = 0;

  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i];
    const img = images[i];
    const dur = Math.max(800, frame.durationMs);
    const totalSteps = Math.max(12, Math.round((dur / 1000) * fps));

    for (let s = 0; s < totalSteps; s++) {
      const rawT = s / Math.max(1, totalSteps - 1);
      const eased = evaluateCubicBezier(frame.bezier, rawT);
      const tState = interpolateTransform(frame.from, frame.to, eased);

      ctx.save();
      ctx.fillStyle = "#0E0D0C";
      ctx.fillRect(0, 0, width, height);

      // Draw image with cover fit + motion transform
      ctx.globalAlpha = clamp(tState.opacity, 0, 1);
      ctx.filter = `blur(${Math.max(0, tState.blur * 0.8).toFixed(1)}px) brightness(${tState.brightness.toFixed(2)})`;
      ctx.translate(width / 2 + tState.x, height / 2 + tState.y);
      ctx.rotate((tState.rotate * Math.PI) / 180);
      ctx.scale(tState.scale, tState.scale);

      const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
      const canvasRatio = width / height;
      let drawW = width;
      let drawH = height;
      if (imgRatio > canvasRatio) {
        drawW = height * imgRatio;
      } else {
        drawH = width / imgRatio;
      }
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      // Measured scrim gradient for crisp typography
      if (frame.layers.scrim) {
        const grad = ctx.createLinearGradient(0, 0, 0, height);
        grad.addColorStop(0, `rgba(14, 13, 12, ${(frame.copy.scrimOpacity * 0.35).toFixed(2)})`);
        grad.addColorStop(0.55, `rgba(14, 13, 12, ${(frame.copy.scrimOpacity * 0.45).toFixed(2)})`);
        grad.addColorStop(1, `rgba(14, 13, 12, ${Math.min(0.92, frame.copy.scrimOpacity + 0.25).toFixed(2)})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }

      // Overlay typography fade-in
      const textAlpha = clamp((rawT - 0.08) * 1.9, 0, 1);
      ctx.save();
      ctx.globalAlpha = textAlpha;
      const padX = 76;
      const baseY = height - 110 + (1 - textAlpha) * 16;

      if (frame.copy.align === "center") {
        ctx.textAlign = "center";
      } else if (frame.copy.align === "right") {
        ctx.textAlign = "right";
      } else {
        ctx.textAlign = "left";
      }
      const anchorX =
        frame.copy.align === "center" ? width / 2 : frame.copy.align === "right" ? width - padX : padX;

      if (frame.layers.kicker) {
        ctx.fillStyle = "#D98B4C";
        ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(frame.copy.kicker, anchorX, baseY - 64);
      }
      if (frame.layers.headline) {
        ctx.fillStyle = "#F4F0EA";
        ctx.font = '600 50px "Cormorant Garamond", Georgia, serif';
        ctx.fillText(frame.copy.headline, anchorX, baseY - 12);
      }
      if (frame.layers.note) {
        ctx.fillStyle = "rgba(244, 240, 234, 0.78)";
        ctx.font = '400 17px "Plus Jakarta Sans", sans-serif';
        const shortNote =
          frame.copy.note.length > 96 ? `${frame.copy.note.slice(0, 93)}...` : frame.copy.note;
        ctx.fillText(shortNote, anchorX, baseY + 26);
      }
      ctx.restore();

      const progressPct = Math.round(((elapsed + (s / totalSteps) * dur) / totalDurationMs) * 100);
      options.onProgress?.(Math.min(98, Math.max(5, progressPct)), `Rendering ${frame.name}...`);

      // Wait ~1 frame duration so MediaRecorder captures real timing
      await new Promise((r) => setTimeout(r, Math.round(1000 / fps)));
    }
    elapsed += dur;
  }

  recorder.stop();
  const blob = await done;
  stream.getTracks().forEach((t) => t.stop());
  options.onProgress?.(100, "Video ready to download.");
  return blob;
}
