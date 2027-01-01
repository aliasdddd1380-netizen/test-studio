import React, { useCallback, useEffect, useRef, useState } from "react";
import type { CubicBezier, EasingPresetId } from "../types/motion";
import { EASING_PRESETS } from "../data/defaultFrames";
import { bezierToCss, clamp, evaluateCubicBezier } from "../utils/motionMath";

interface BezierEditorProps {
  bezier: CubicBezier;
  presetId: EasingPresetId;
  onChange: (nextBezier: CubicBezier, nextPreset: EasingPresetId) => void;
}

const SIZE = 188;
const PAD = 26;
const INNER = SIZE - PAD * 2;

export const BezierEditor: React.FC<BezierEditorProps> = ({ bezier, presetId, onChange }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dragging, setDragging] = useState<"p1" | "p2" | null>(null);
  const [dotProgress, setDotProgress] = useState(0);

  // Subtle live preview droplet sliding along curve
  useEffect(() => {
    let raf = 0;
    let start = performance.now();
    const tick = (now: number) => {
      const t = ((now - start) % 1900) / 1900;
      const active = clamp(t / 0.72, 0, 1);
      setDotProgress(active);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [bezier.x1, bezier.y1, bezier.x2, bezier.y2]);

  const toSvg = (x: number, y: number) => ({
    sx: PAD + x * INNER,
    sy: PAD + (1 - y) * INNER,
  });

  const handlePointerMove = useCallback(
    (e: PointerEvent) => {
      if (!dragging || !svgRef.current) return;
      const rect = svgRef.current.getBoundingClientRect();
      const nx = clamp((e.clientX - rect.left - PAD) / INNER, 0, 1);
      const ny = clamp(1 - (e.clientY - rect.top - PAD) / INNER, -0.35, 1.55);

      const roundedX = Math.round(nx * 100) / 100;
      const roundedY = Math.round(ny * 100) / 100;

      if (dragging === "p1") {
        onChange({ ...bezier, x1: roundedX, y1: roundedY }, "custom");
      } else {
        onChange({ ...bezier, x2: roundedX, y2: roundedY }, "custom");
      }
    },
    [bezier, dragging, onChange],
  );

  useEffect(() => {
    if (!dragging) return;
    const up = () => setDragging(null);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", up);
    };
  }, [dragging, handlePointerMove]);

  const p0 = toSvg(0, 0);
  const p1 = toSvg(bezier.x1, bezier.y1);
  const p2 = toSvg(bezier.x2, bezier.y2);
  const p3 = toSvg(1, 1);

  const easedY = evaluateCubicBezier(bezier, dotProgress);
  const previewDot = toSvg(dotProgress, easedY);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-1.5">
        {EASING_PRESETS.map((preset) => {
          const active = presetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onChange({ ...preset.bezier }, preset.id)}
              className={`px-2.5 py-2 text-left text-xs transition-colors rounded-md whitespace-nowrap truncate border ${
                active
                  ? "bg-[#C87A3A]/15 text-[#F4F0EA] border-[#C87A3A]/60"
                  : "bg-[#161412] text-[#A89F93] border-[#F4F0EA]/8 hover:text-[#F4F0EA] hover:border-[#F4F0EA]/20"
              }`}
              title={preset.description}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      <div className="flex flex-col items-center rounded-md bg-[#110F0E] border border-[#F4F0EA]/8 p-3">
        <div className="w-full flex items-center justify-between mb-2">
          <span className="text-[11px] text-[#A89F93]">Curve Editor</span>
          <span className="font-mono text-[11px] text-[#D98B4C] tabular-nums">
            {bezier.x1.toFixed(2)}, {bezier.y1.toFixed(2)}, {bezier.x2.toFixed(2)}, {bezier.y2.toFixed(2)}
          </span>
        </div>

        <svg
          ref={svgRef}
          width={SIZE}
          height={SIZE}
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          className="select-none touch-none"
          aria-label="Interactive cubic bezier easing curve"
        >
          {/* Bounding box */}
          <rect
            x={PAD}
            y={PAD}
            width={INNER}
            height={INNER}
            fill="rgba(244,240,234,0.02)"
            stroke="rgba(244,240,234,0.1)"
            strokeWidth={1}
          />
          {/* Subtle midpoint grid */}
          <line
            x1={PAD + INNER * 0.5}
            y1={PAD}
            x2={PAD + INNER * 0.5}
            y2={PAD + INNER}
            stroke="rgba(244,240,234,0.06)"
            strokeDasharray="3 3"
          />
          <line
            x1={PAD}
            y1={PAD + INNER * 0.5}
            x2={PAD + INNER}
            y2={PAD + INNER * 0.5}
            stroke="rgba(244,240,234,0.06)"
            strokeDasharray="3 3"
          />
          {/* Linear guide */}
          <line
            x1={p0.sx}
            y1={p0.sy}
            x2={p3.sx}
            y2={p3.sy}
            stroke="rgba(244,240,234,0.12)"
            strokeWidth={1}
          />

          {/* Handle tangents */}
          <line
            x1={p0.sx}
            y1={p0.sy}
            x2={p1.sx}
            y2={p1.sy}
            stroke="rgba(200,122,58,0.6)"
            strokeWidth={1.25}
          />
          <line
            x1={p3.sx}
            y1={p3.sy}
            x2={p2.sx}
            y2={p2.sy}
            stroke="rgba(244,240,234,0.45)"
            strokeWidth={1.25}
          />

          {/* Main bezier curve */}
          <path
            d={`M ${p0.sx} ${p0.sy} C ${p1.sx} ${p1.sy}, ${p2.sx} ${p2.sy}, ${p3.sx} ${p3.sy}`}
            fill="none"
            stroke="#C87A3A"
            strokeWidth={2.25}
            strokeLinecap="round"
          />

          {/* Animated preview marker */}
          <circle
            cx={previewDot.sx}
            cy={previewDot.sy}
            r={3.5}
            fill="#F4F0EA"
            opacity={0.9}
          />

          {/* Endpoints */}
          <circle cx={p0.sx} cy={p0.sy} r={3} fill="#A89F93" />
          <circle cx={p3.sx} cy={p3.sy} r={3} fill="#A89F93" />

          {/* Draggable P1 */}
          <circle
            cx={p1.sx}
            cy={p1.sy}
            r={7}
            fill="#C87A3A"
            stroke="#0E0D0C"
            strokeWidth={2}
            className="cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => {
              e.preventDefault();
              setDragging("p1");
            }}
          />

          {/* Draggable P2 */}
          <circle
            cx={p2.sx}
            cy={p2.sy}
            r={7}
            fill="#F4F0EA"
            stroke="#0E0D0C"
            strokeWidth={2}
            className="cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => {
              e.preventDefault();
              setDragging("p2");
            }}
          />
        </svg>

        {/* Preview bar showing real horizontal easing travel */}
        <div className="w-full mt-3 pt-2.5 border-t border-[#F4F0EA]/8">
          <div className="relative h-1.5 rounded-full bg-[#F4F0EA]/8 overflow-hidden">
            <div
              className="absolute top-0 h-full w-6 rounded-full bg-[#C87A3A]"
              style={{
                left: `calc(${clamp(easedY * 100, 0, 100)}% - 12px)`,
              }}
            />
          </div>
          <p className="mt-1.5 font-mono text-[10px] text-[#736B61] truncate text-center">
            {bezierToCss(bezier)}
          </p>
        </div>
      </div>
    </div>
  );
};
