import React, { useEffect, useRef, useState } from "react";
import { ArrowDown, SlidersHorizontal, Play, MousePointerClick } from "lucide-react";
import type { MotionFrame } from "../types/motion";
import { CLICK_EFFECT_LABELS, TRIGGER_MODE_LABELS } from "../data/defaultFrames";
import {
  clamp,
  evaluateCubicBezier,
  getClickEffectOverlayTransform,
  interpolateTransform,
  transformToStyle,
} from "../utils/motionMath";

interface ScrollStoryViewProps {
  frames: MotionFrame[];
  onEditFrame: (frameId: string) => void;
  onOpenStudio: () => void;
  onOpenExport: () => void;
}

interface ChapterSectionProps {
  frame: MotionFrame;
  index: number;
  total: number;
  onEditFrame: (frameId: string) => void;
  registerRef: (id: string, el: HTMLElement | null) => void;
  progress: number;
}

const SteamOverlay: React.FC = () => (
  <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
    <div
      className="steam-drift absolute bottom-[24%] left-[44%] h-44 w-28 rounded-full bg-gradient-to-t from-[#F4F0EA]/12 via-[#F4F0EA]/6 to-transparent blur-2xl"
      style={{ animationDelay: "0s" }}
    />
    <div
      className="steam-drift absolute bottom-[28%] left-[51%] h-52 w-32 rounded-full bg-gradient-to-t from-[#D98B4C]/12 via-[#F4F0EA]/5 to-transparent blur-3xl"
      style={{ animationDelay: "1.4s" }}
    />
    <div
      className="steam-drift absolute bottom-[22%] left-[47%] h-40 w-24 rounded-full bg-gradient-to-t from-[#F4F0EA]/10 to-transparent blur-2xl"
      style={{ animationDelay: "2.8s" }}
    />
  </div>
);

const ChapterSection: React.FC<ChapterSectionProps> = ({
  frame,
  index,
  total,
  onEditFrame,
  registerRef,
  progress,
}) => {
  const [clickPulse, setClickPulse] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const rafRef = useRef<number | null>(null);

  const fireClickAnimation = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    const start = performance.now();
    const dur = Math.max(480, Math.min(1200, frame.durationMs * 0.75));
    const step = (now: number) => {
      const t = clamp((now - start) / dur, 0, 1);
      setClickPulse(t);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        setClickPulse(0);
      }
    };
    rafRef.current = requestAnimationFrame(step);
  };

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const eased = evaluateCubicBezier(frame.bezier, clamp(progress, 0, 1));
  const baseState = interpolateTransform(frame.from, frame.to, eased);
  const parallaxShift = (0.5 - progress) * frame.parallaxDepth * 0.65;
  const computedState = {
    ...baseState,
    y: baseState.y + parallaxShift,
    scale: hovered && frame.trigger === "hover" ? baseState.scale * 1.045 : baseState.scale,
  };
  const imgStyle = transformToStyle(computedState);
  const clickStyle = getClickEffectOverlayTransform(frame.clickEffect, clickPulse);

  const alignClasses =
    frame.copy.align === "center"
      ? "items-center text-center mx-auto"
      : frame.copy.align === "right"
        ? "items-end text-right ml-auto"
        : "items-start text-left mr-auto";

  const textTranslate = (1 - eased) * 28;
  const textOpacity = clamp(0.18 + eased * 0.88, 0, 1);

  return (
    <section
      id={frame.id}
      ref={(el) => registerRef(frame.id, el)}
      className="relative w-full min-h-[92vh] overflow-hidden border-b border-[#F4F0EA]/8 bg-[#0E0D0C]"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Clickable full-bleed coffee frame */}
      <button
        type="button"
        onClick={fireClickAnimation}
        aria-label={`Play ${CLICK_EFFECT_LABELS[frame.clickEffect].label} animation on ${frame.name}`}
        className="group absolute inset-0 w-full h-full cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C87A3A] focus-visible:ring-inset"
      >
        <div
          className="absolute inset-0 transition-transform duration-300 ease-out"
          style={clickStyle}
        >
          {frame.layers.image && !imgFailed ? (
            <img
              src={frame.imageUrl}
              alt={frame.imageAlt}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover select-none"
              style={imgStyle}
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#1C1714] via-[#12100E] to-[#241B14] flex items-center justify-center">
              <span className="font-display text-3xl text-[#A89F93]">{frame.name}</span>
            </div>
          )}
        </div>

        {/* Measured contrast scrim */}
        {frame.layers.scrim && (
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: `linear-gradient(180deg, rgba(14,13,12,${(frame.copy.scrimOpacity * 0.45).toFixed(2)}) 0%, rgba(14,13,12,${(frame.copy.scrimOpacity * 0.35).toFixed(2)}) 45%, rgba(14,13,12,${Math.min(0.92, frame.copy.scrimOpacity + 0.3).toFixed(2)}) 100%)`,
            }}
          />
        )}

        {/* Optional soft drifting steam layer */}
        {frame.layers.steam && frame.copy.showSteam && <SteamOverlay />}
      </button>

      {/* Editorial overlay content */}
      <div className="pointer-events-none relative z-10 max-w-[1280px] mx-auto px-6 md:px-12 min-h-[92vh] flex flex-col justify-between py-14 md:py-20">
        {/* Top quiet editorial row */}
        <div className="flex items-center justify-between gap-4 text-xs text-[#A89F93]">
          <div className="flex items-center gap-2.5 tabular-nums">
            <span className="text-[#F4F0EA] font-medium">
              {String(index + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
            </span>
            <span aria-hidden="true">·</span>
            <span>{TRIGGER_MODE_LABELS[frame.trigger]}</span>
            <span aria-hidden="true">·</span>
            <span>{frame.durationMs}ms</span>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEditFrame(frame.id);
            }}
            className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#F4F0EA] bg-[#161412]/80 hover:bg-[#1E1B18] border border-[#F4F0EA]/16 rounded-md backdrop-blur-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#D98B4C]" />
            Edit Frame
          </button>
        </div>

        {/* Bottom focal headline & tasting line */}
        <div
          className={`max-w-2xl flex flex-col ${alignClasses}`}
          style={{
            opacity: textOpacity,
            transform: `translate3d(0, ${textTranslate.toFixed(1)}px, 0)`,
            willChange: "transform, opacity",
          }}
        >
          {frame.layers.kicker && (
            <p className="text-xs md:text-sm tracking-[0.04em] text-[#D98B4C] font-medium mb-3">
              {frame.copy.kicker}
            </p>
          )}
          {frame.layers.headline && (
            <h2
              className="font-display text-[#F4F0EA] font-semibold leading-[1.05] tracking-[-0.015em]"
              style={{
                fontSize: "clamp(2.35rem, 4.6vw, 4.25rem)",
                textWrap: "balance",
              }}
            >
              {frame.copy.headline}
            </h2>
          )}
          {frame.layers.note && (
            <p className="mt-4 text-[15px] md:text-base text-[#E6E0D6]/85 leading-relaxed max-w-[56ch]">
              {frame.copy.note}
            </p>
          )}

          {/* Clean unboxed metadata separators */}
          <div className="mt-7 pt-5 border-t border-[#F4F0EA]/14 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[#A89F93]">
            <span>{frame.copy.origin}</span>
            <span aria-hidden="true">·</span>
            <span>{frame.copy.tasting}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{frame.copy.temperature}</span>
          </div>

          <div className="mt-5 flex items-center gap-4 text-xs text-[#D98B4C]">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                fireClickAnimation();
              }}
              className="pointer-events-auto inline-flex items-center gap-1.5 hover:text-[#F4F0EA] transition-colors cursor-pointer whitespace-nowrap"
            >
              <MousePointerClick className="w-3.5 h-3.5" />
              Click image for {CLICK_EFFECT_LABELS[frame.clickEffect].label}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};

export const ScrollStoryView: React.FC<ScrollStoryViewProps> = ({
  frames,
  onEditFrame,
  onOpenStudio,
  onOpenExport,
}) => {
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const [progressMap, setProgressMap] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    frames.forEach((f, idx) => {
      initial[f.id] = idx === 0 ? 0.85 : 0.25;
    });
    return initial;
  });
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    let raf = 0;
    const computeProgress = () => {
      const vh = window.innerHeight || 800;
      const next: Record<string, number> = {};
      let closestIdx = 0;
      let closestDist = Number.POSITIVE_INFINITY;

      frames.forEach((frame, idx) => {
        const el = sectionRefs.current[frame.id];
        if (!el) {
          next[frame.id] = idx === 0 ? 1 : 0;
          return;
        }
        const rect = el.getBoundingClientRect();
        // Progress reaches 1.0 when section fills/passes viewport center
        const raw = (vh - rect.top) / (vh * 0.95);
        next[frame.id] = clamp(raw, 0, 1);

        const centerDist = Math.abs(rect.top + rect.height * 0.45 - vh * 0.5);
        if (centerDist < closestDist) {
          closestDist = centerDist;
          closestIdx = idx;
        }
      });

      setProgressMap(next);
      setActiveIndex(closestIdx);
    };

    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(computeProgress);
    };

    computeProgress();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [frames]);

  const jumpToFrame = (frameId: string) => {
    const el = sectionRefs.current[frameId];
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="relative bg-[#0E0D0C]">
      {/* Opening editorial hero banner bridging into the animated chapters */}
      <div className="relative border-b border-[#F4F0EA]/8 bg-[#0E0D0C]">
        <div className="max-w-[1280px] mx-auto px-6 md:px-12 py-12 md:py-16 flex flex-col md:flex-row md:items-end justify-between gap-8">
          <div className="max-w-2xl">
            <p className="text-xs tracking-[0.06em] text-[#D98B4C] font-medium mb-3">
              Interactive Coffee Motion Sequence
            </p>
            <h1
              className="font-display font-semibold text-[#F4F0EA] leading-[1.04] tracking-[-0.02em]"
              style={{
                fontSize: "clamp(2.5rem, 4.5vw, 4rem)",
                textWrap: "balance",
              }}
            >
              Every frame choreographed for scroll and click
            </h1>
            <p className="mt-4 text-[15px] text-[#A89F93] leading-relaxed max-w-[60ch]">
              Scroll through five specialty coffee chapters driven by your custom easing curves, click directly on any frame to fire its tactile animation, or open the studio to tune every keyframe.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenStudio}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#C87A3A] text-[#0E0D0C] hover:bg-[#D98B4C] rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Open Frame Studio
            </button>
            <button
              type="button"
              onClick={onOpenExport}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-[#F4F0EA] bg-[#161412] hover:bg-[#1E1B18] border border-[#F4F0EA]/14 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              Export Code & Video
            </button>
          </div>
        </div>
      </div>

      {/* Right-side quiet vertical chapter rail */}
      <aside
        aria-label="Story chapter navigation"
        className="hidden lg:flex fixed right-6 top-1/2 -translate-y-1/2 z-30 flex-col items-end gap-3"
      >
        {frames.map((frame, i) => {
          const active = i === activeIndex;
          return (
            <button
              key={frame.id}
              type="button"
              onClick={() => jumpToFrame(frame.id)}
              title={frame.name}
              className="group flex items-center gap-2.5 py-0.5 cursor-pointer"
            >
              <span
                className={`text-[11px] font-mono tabular-nums transition-opacity ${
                  active ? "text-[#F4F0EA] opacity-100" : "text-[#A89F93] opacity-0 group-hover:opacity-100"
                }`}
              >
                {String(i + 1).padStart(2, "0")}
              </span>
              <span
                className={`block h-[2px] transition-all duration-200 ${
                  active ? "w-7 bg-[#C87A3A]" : "w-3 bg-[#F4F0EA]/28 group-hover:w-5 group-hover:bg-[#F4F0EA]/60"
                }`}
              />
            </button>
          );
        })}
      </aside>

      {/* The 5 scroll-choreographed coffee chapters */}
      {frames.map((frame, idx) => (
        <ChapterSection
          key={frame.id}
          frame={frame}
          index={idx}
          total={frames.length}
          onEditFrame={onEditFrame}
          registerRef={(id, el) => {
            sectionRefs.current[id] = el;
          }}
          progress={progressMap[frame.id] ?? 0.5}
        />
      ))}

      {/* Quiet studio footer */}
      <footer className="border-t border-[#F4F0EA]/8 bg-[#0E0D0C]">
        <div className="max-w-[1280px] mx-auto px-6 md:px-12 py-12 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <p className="font-display text-2xl font-semibold text-[#F4F0EA]">Kova Roasters</p>
            <p className="text-xs text-[#A89F93] mt-1">
              {frames.length} choreographed frames · Custom cubic-bezier curves · Click & scroll motion
            </p>
          </div>
          <div className="flex items-center gap-6 text-sm text-[#A89F93]">
            <button
              type="button"
              onClick={() => jumpToFrame(frames[0].id)}
              className="hover:text-[#F4F0EA] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowDown className="w-3.5 h-3.5 rotate-180" />
              Back to Top
            </button>
            <button
              type="button"
              onClick={onOpenStudio}
              className="hover:text-[#F4F0EA] transition-colors cursor-pointer"
            >
              Frame Studio
            </button>
            <button
              type="button"
              onClick={onOpenExport}
              className="hover:text-[#F4F0EA] transition-colors cursor-pointer"
            >
              Export
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
