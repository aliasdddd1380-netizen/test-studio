import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, X } from "lucide-react";
import type { MotionFrame } from "../types/motion";
import { CLICK_EFFECT_LABELS } from "../data/defaultFrames";
import {
  clamp,
  evaluateCubicBezier,
  getClickEffectOverlayTransform,
  interpolateTransform,
  transformToStyle,
} from "../utils/motionMath";

interface PreviewOverlayProps {
  frames: MotionFrame[];
  onClose: () => void;
}

export const PreviewOverlay: React.FC<PreviewOverlayProps> = ({ frames, onClose }) => {
  const [idx, setIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [clickPulse, setClickPulse] = useState(0);
  const clickRafRef = useRef<number | null>(null);

  const frame = frames[idx] ?? frames[0];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") {
        setIdx((i) => (i + 1) % frames.length);
        setProgress(0);
      }
      if (e.key === "ArrowLeft") {
        setIdx((i) => (i - 1 + frames.length) % frames.length);
        setProgress(0);
      }
      if (e.code === "Space") {
        e.preventDefault();
        setPlaying((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [frames.length, onClose]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      setProgress((prev) => {
        const next = prev + dt / Math.max(900, frame.durationMs + 1100);
        if (next >= 1) {
          setIdx((i) => (i + 1) % frames.length);
          return 0;
        }
        return next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [frame.durationMs, frames.length, playing]);

  const fireClick = () => {
    if (clickRafRef.current) cancelAnimationFrame(clickRafRef.current);
    const start = performance.now();
    const step = (now: number) => {
      const t = clamp((now - start) / 760, 0, 1);
      setClickPulse(t);
      if (t < 1) clickRafRef.current = requestAnimationFrame(step);
      else setClickPulse(0);
    };
    clickRafRef.current = requestAnimationFrame(step);
  };

  useEffect(() => {
    return () => {
      if (clickRafRef.current) cancelAnimationFrame(clickRafRef.current);
    };
  }, []);

  const animProgress = clamp(progress / 0.65, 0, 1);
  const eased = evaluateCubicBezier(frame.bezier, animProgress);
  const style = transformToStyle(interpolateTransform(frame.from, frame.to, eased));
  const clickStyle = getClickEffectOverlayTransform(frame.clickEffect, clickPulse);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#080706] flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Fullscreen motion preview"
    >
      {/* Top quiet chrome */}
      <div className="relative z-20 flex items-center justify-between px-6 py-4 bg-gradient-to-b from-black/75 to-transparent">
        <div className="flex items-center gap-3 text-xs text-[#A89F93] tabular-nums">
          <span className="font-display text-lg text-[#F4F0EA] font-semibold">Kova Roasters</span>
          <span aria-hidden="true">·</span>
          <span>
            {String(idx + 1).padStart(2, "0")} / {String(frames.length).padStart(2, "0")}
          </span>
          <span aria-hidden="true">·</span>
          <span className="hidden sm:inline">{frame.name}</span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#F4F0EA] bg-[#161412]/80 hover:bg-[#221E1B] border border-[#F4F0EA]/16 rounded-md cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
          Close
        </button>
      </div>

      {/* Main animated frame */}
      <button
        type="button"
        onClick={fireClick}
        className="relative flex-1 w-full overflow-hidden cursor-pointer text-left"
        aria-label={`Click to trigger ${CLICK_EFFECT_LABELS[frame.clickEffect].label}`}
      >
        <div className="absolute inset-0" style={clickStyle}>
          <img
            src={frame.imageUrl}
            alt={frame.imageAlt}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
            style={style}
          />
        </div>

        {frame.layers.scrim && (
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: `linear-gradient(180deg, rgba(8,7,6,0.22) 0%, rgba(8,7,6,0.25) 45%, rgba(8,7,6,0.88) 100%)`,
            }}
          />
        )}

        <div className="pointer-events-none relative z-10 h-full max-w-[1160px] mx-auto px-6 md:px-12 pb-16 flex flex-col justify-end">
          <div
            className="max-w-2xl"
            style={{
              opacity: clamp(0.15 + eased * 0.9, 0, 1),
              transform: `translate3d(0, ${((1 - eased) * 26).toFixed(1)}px, 0)`,
            }}
          >
            {frame.layers.kicker && (
              <p className="text-xs tracking-[0.05em] text-[#D98B4C] font-medium mb-2.5">
                {frame.copy.kicker}
              </p>
            )}
            {frame.layers.headline && (
              <h2
                className="font-display font-semibold text-[#F4F0EA] leading-[1.05]"
                style={{ fontSize: "clamp(2.4rem, 4.8vw, 4.4rem)", textWrap: "balance" }}
              >
                {frame.copy.headline}
              </h2>
            )}
            {frame.layers.note && (
              <p className="mt-4 text-sm md:text-base text-[#E6E0D6]/85 max-w-[56ch] leading-relaxed">
                {frame.copy.note}
              </p>
            )}
          </div>
        </div>
      </button>

      {/* Bottom playback progress & controls */}
      <div className="relative z-20 px-6 py-4 bg-[#0B0A09] border-t border-[#F4F0EA]/8 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setIdx((i) => (i - 1 + frames.length) % frames.length);
              setProgress(0);
            }}
            aria-label="Previous frame"
            className="p-2 rounded text-[#A89F93] hover:text-[#F4F0EA] cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? "Pause preview" : "Play preview"}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#C87A3A] text-[#0E0D0C] text-xs font-medium hover:bg-[#D98B4C] cursor-pointer"
          >
            {playing ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            {playing ? "Pause" : "Play"}
          </button>
          <button
            type="button"
            onClick={() => {
              setIdx((i) => (i + 1) % frames.length);
              setProgress(0);
            }}
            aria-label="Next frame"
            className="p-2 rounded text-[#A89F93] hover:text-[#F4F0EA] cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="w-full max-w-md flex items-center gap-2">
          {frames.map((f, i) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setIdx(i);
                setProgress(0);
              }}
              aria-label={`Jump to ${f.name}`}
              className="flex-1 h-1.5 rounded-full bg-[#F4F0EA]/14 overflow-hidden cursor-pointer"
            >
              <div
                className="h-full bg-[#C87A3A]"
                style={{
                  width: i < idx ? "100%" : i === idx ? `${Math.round(progress * 100)}%` : "0%",
                }}
              />
            </button>
          ))}
        </div>

        <span className="text-xs text-[#736B61] hidden md:inline">
          Click stage for {CLICK_EFFECT_LABELS[frame.clickEffect].label}
        </span>
      </div>
    </div>
  );
};
