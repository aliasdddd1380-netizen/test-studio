import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  Grid,
  MousePointerClick,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Trash2,
} from "lucide-react";
import type {
  ClickEffect,
  CubicBezier,
  EasingPresetId,
  MotionFrame,
  SelectedLayer,
  TransformState,
  TriggerMode,
} from "../types/motion";
import { CLICK_EFFECT_LABELS, TRIGGER_MODE_LABELS } from "../data/defaultFrames";
import {
  bezierToCss,
  clamp,
  evaluateCubicBezier,
  getClickEffectOverlayTransform,
  interpolateTransform,
  transformToStyle,
} from "../utils/motionMath";
import { BezierEditor } from "./BezierEditor";

interface FrameStudioViewProps {
  frames: MotionFrame[];
  selectedFrameId: string;
  onSelectFrame: (id: string) => void;
  onUpdateFrame: (id: string, updater: (frame: MotionFrame) => MotionFrame) => void;
  onApplyEasingToAll: (bezier: CubicBezier, presetId: EasingPresetId) => void;
  onDuplicateFrame: (id: string) => void;
  onDeleteFrame: (id: string) => void;
  onMoveFrame: (id: string, dir: -1 | 1) => void;
  onResetAll: () => void;
}

type InspectorTab = "motion" | "transform" | "trigger" | "content";

export const FrameStudioView: React.FC<FrameStudioViewProps> = ({
  frames,
  selectedFrameId,
  onSelectFrame,
  onUpdateFrame,
  onApplyEasingToAll,
  onDuplicateFrame,
  onDeleteFrame,
  onMoveFrame,
  onResetAll,
}) => {
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("motion");
  const [keyframeSide, setKeyframeSide] = useState<"from" | "to">("from");
  const [selectedLayer, setSelectedLayer] = useState<SelectedLayer>("image");
  const [showGuides, setShowGuides] = useState(true);

  // Playback state across the whole timeline
  const [isPlaying, setIsPlaying] = useState(false);
  const [loopEnabled, setLoopEnabled] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<0.5 | 1 | 2>(1);
  const [stageMode, setStageMode] = useState<"timeline" | "scroll" | "click">("timeline");

  // Local frame progress 0..1
  const [frameProgress, setFrameProgress] = useState(1);
  // Click trigger effect pulse 0..1
  const [clickPulse, setClickPulse] = useState(0);
  const [imgErrorMap, setImgErrorMap] = useState<Record<string, boolean>>({});
  const clickRafRef = useRef<number | null>(null);
  const playRafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);

  const selectedIndex = Math.max(
    0,
    frames.findIndex((f) => f.id === selectedFrameId),
  );
  const activeFrame = frames[selectedIndex] ?? frames[0];

  const totalDurationMs = useMemo(
    () => frames.reduce((sum, f) => sum + f.durationMs, 0),
    [frames],
  );

  // Playhead advance loop
  useEffect(() => {
    if (!isPlaying) {
      if (playRafRef.current) cancelAnimationFrame(playRafRef.current);
      return;
    }

    lastTimeRef.current = performance.now();
    const tick = (now: number) => {
      const dt = (now - lastTimeRef.current) * playbackSpeed;
      lastTimeRef.current = now;
      const step = dt / Math.max(250, activeFrame.durationMs);

      setFrameProgress((prev) => {
        const next = prev + step;
        if (next >= 1) {
          const nextIdx = selectedIndex + 1;
          if (nextIdx < frames.length) {
            onSelectFrame(frames[nextIdx].id);
            return 0;
          }
          if (loopEnabled) {
            onSelectFrame(frames[0].id);
            return 0;
          }
          setIsPlaying(false);
          return 1;
        }
        return next;
      });

      playRafRef.current = requestAnimationFrame(tick);
    };

    playRafRef.current = requestAnimationFrame(tick);
    return () => {
      if (playRafRef.current) cancelAnimationFrame(playRafRef.current);
    };
  }, [activeFrame.durationMs, frames, isPlaying, loopEnabled, onSelectFrame, playbackSpeed, selectedIndex]);

  // Keyboard shortcuts for frame-by-frame control
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        const next = frames[Math.min(frames.length - 1, selectedIndex + 1)];
        if (next) {
          onSelectFrame(next.id);
          setFrameProgress(1);
        }
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        const prev = frames[Math.max(0, selectedIndex - 1)];
        if (prev) {
          onSelectFrame(prev.id);
          setFrameProgress(1);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [frames, onSelectFrame, selectedIndex]);

  const fireClickAnimation = () => {
    if (clickRafRef.current) cancelAnimationFrame(clickRafRef.current);
    const start = performance.now();
    const dur = Math.max(450, Math.min(1250, activeFrame.durationMs * 0.78));
    const step = (now: number) => {
      const t = clamp((now - start) / dur, 0, 1);
      setClickPulse(t);
      if (t < 1) {
        clickRafRef.current = requestAnimationFrame(step);
      } else {
        setClickPulse(0);
      }
    };
    clickRafRef.current = requestAnimationFrame(step);
  };

  useEffect(() => {
    return () => {
      if (clickRafRef.current) cancelAnimationFrame(clickRafRef.current);
    };
  }, []);

  const replayCurrentFrame = () => {
    setIsPlaying(false);
    setFrameProgress(0);
    const start = performance.now();
    const dur = Math.max(300, activeFrame.durationMs);
    const animate = (now: number) => {
      const t = clamp((now - start) / dur, 0, 1);
      setFrameProgress(t);
      if (t < 1) {
        playRafRef.current = requestAnimationFrame(animate);
      }
    };
    if (playRafRef.current) cancelAnimationFrame(playRafRef.current);
    playRafRef.current = requestAnimationFrame(animate);
  };

  const easedT = evaluateCubicBezier(activeFrame.bezier, frameProgress);
  const currentTransform = interpolateTransform(activeFrame.from, activeFrame.to, easedT);
  const imageStyle = transformToStyle(currentTransform);
  const clickStyle = getClickEffectOverlayTransform(activeFrame.clickEffect, clickPulse);

  const updateTransformValue = (key: keyof TransformState, val: number) => {
    onUpdateFrame(activeFrame.id, (f) => ({
      ...f,
      [keyframeSide]: {
        ...f[keyframeSide],
        [key]: val,
      },
    }));
  };

  const toggleLayerVisibility = (layer: keyof MotionFrame["layers"]) => {
    onUpdateFrame(activeFrame.id, (f) => ({
      ...f,
      layers: {
        ...f.layers,
        [layer]: !f.layers[layer],
      },
    }));
  };

  // Cumulative elapsed time for timeline readout
  const elapsedBeforeCurrent = frames
    .slice(0, selectedIndex)
    .reduce((sum, f) => sum + f.durationMs, 0);
  const playheadTimeMs = Math.round(elapsedBeforeCurrent + activeFrame.durationMs * frameProgress);

  const alignClass =
    activeFrame.copy.align === "center"
      ? "items-center text-center mx-auto"
      : activeFrame.copy.align === "right"
        ? "items-end text-right ml-auto"
        : "items-start text-left mr-auto";

  const activeTransformSet = activeFrame[keyframeSide];

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#0E0D0C] flex flex-col lg:grid lg:grid-cols-[276px_minmax(0,1fr)_328px] lg:grid-rows-[minmax(0,1fr)_148px]">
      {/* Left Rail: Frames & Layers */}
      <aside className="border-b lg:border-b-0 lg:border-r border-[#F4F0EA]/8 bg-[#131110] flex flex-col min-h-0 lg:row-span-1 overflow-y-auto">
        <div className="px-4 py-3.5 border-b border-[#F4F0EA]/8 flex items-center justify-between">
          <span className="text-xs font-medium text-[#F4F0EA]">Storyboard Frames</span>
          <span className="font-mono text-[11px] text-[#A89F93] tabular-nums">
            {frames.length}
          </span>
        </div>

        <div className="p-2.5 space-y-1.5">
          {frames.map((frame, i) => {
            const active = frame.id === activeFrame.id;
            return (
              <div
                key={frame.id}
                className={`group rounded-md border transition-colors ${
                  active
                    ? "bg-[#1D1916] border-[#C87A3A]/70"
                    : "bg-[#161412]/70 border-[#F4F0EA]/6 hover:border-[#F4F0EA]/18"
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectFrame(frame.id);
                    setIsPlaying(false);
                    setFrameProgress(1);
                  }}
                  className="w-full p-2 flex items-center gap-2.5 text-left cursor-pointer"
                >
                  <div className="w-16 h-10 rounded overflow-hidden bg-[#0E0D0C] shrink-0 border border-[#F4F0EA]/10">
                    {!imgErrorMap[frame.id] ? (
                      <img
                        src={frame.imageUrl}
                        alt={frame.name}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setImgErrorMap((prev) => ({ ...prev, [frame.id]: true }))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-[#1C1714]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-xs font-medium truncate ${
                        active ? "text-[#F4F0EA]" : "text-[#C7BEB2]"
                      }`}
                    >
                      {frame.name}
                    </p>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#736B61] truncate">
                      <span>{TRIGGER_MODE_LABELS[frame.trigger]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{frame.durationMs}ms</span>
                    </div>
                  </div>
                </button>

                {active && (
                  <div className="px-2 pb-2 pt-1 flex items-center justify-between border-t border-[#F4F0EA]/6">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onMoveFrame(frame.id, -1)}
                        disabled={i === 0}
                        title="Move frame up"
                        className="p-1 text-[#A89F93] hover:text-[#F4F0EA] disabled:opacity-30 cursor-pointer"
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onMoveFrame(frame.id, 1)}
                        disabled={i === frames.length - 1}
                        title="Move frame down"
                        className="p-1 text-[#A89F93] hover:text-[#F4F0EA] disabled:opacity-30 cursor-pointer"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onDuplicateFrame(frame.id)}
                        title="Duplicate frame"
                        className="p-1 text-[#A89F93] hover:text-[#F4F0EA] cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteFrame(frame.id)}
                        disabled={frames.length <= 1}
                        title="Delete frame"
                        className="p-1 text-[#A89F93] hover:text-[#F4F0EA] disabled:opacity-30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Layers inside active frame */}
        <div className="mt-2 border-t border-[#F4F0EA]/8 px-4 py-3 flex items-center justify-between">
          <span className="text-xs font-medium text-[#F4F0EA]">Frame Layers</span>
          <span className="text-[11px] text-[#736B61]">Click to inspect</span>
        </div>
        <div className="px-2.5 pb-4 space-y-1">
          {(
            [
              { id: "image", label: "Coffee Photograph" },
              { id: "kicker", label: "Chapter Kicker" },
              { id: "headline", label: "Display Headline" },
              { id: "note", label: "Tasting Copy" },
              { id: "steam", label: "Drifting Steam" },
            ] as { id: SelectedLayer; label: string }[]
          ).map((layer) => {
            const visible = activeFrame.layers[layer.id];
            const selected = selectedLayer === layer.id;
            return (
              <div
                key={layer.id}
                className={`flex items-center justify-between px-2.5 py-2 rounded-md text-xs transition-colors ${
                  selected
                    ? "bg-[#1D1916] text-[#F4F0EA]"
                    : "text-[#A89F93] hover:bg-[#191614] hover:text-[#F4F0EA]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedLayer(layer.id);
                    if (layer.id === "headline" || layer.id === "kicker" || layer.id === "note") {
                      setInspectorTab("content");
                    }
                  }}
                  className="flex-1 text-left truncate cursor-pointer"
                >
                  {layer.label}
                </button>
                <button
                  type="button"
                  onClick={() => toggleLayerVisibility(layer.id)}
                  aria-label={`Toggle ${layer.label} visibility`}
                  className="p-1 text-[#A89F93] hover:text-[#F4F0EA] cursor-pointer"
                >
                  {visible ? (
                    <Eye className="w-3.5 h-3.5" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 opacity-45" />
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </aside>

      {/* Center Interactive Motion Artboard */}
      <main className="bg-[#0B0A09] canvas-grid flex flex-col min-w-0 lg:row-span-1">
        {/* Stage Toolbar */}
        <div className="px-4 md:px-6 py-3 border-b border-[#F4F0EA]/8 bg-[#12100F]/90 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#181513] rounded-md border border-[#F4F0EA]/8">
            {(
              [
                { id: "timeline", label: "Frame Scrub" },
                { id: "scroll", label: "Scroll Test" },
                { id: "click", label: "Click Stage" },
              ] as { id: "timeline" | "scroll" | "click"; label: string }[]
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setStageMode(mode.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  stageMode === mode.id
                    ? "bg-[#C87A3A] text-[#0E0D0C]"
                    : "text-[#A89F93] hover:text-[#F4F0EA]"
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={replayCurrentFrame}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#F4F0EA] bg-[#181513] hover:bg-[#221E1B] border border-[#F4F0EA]/12 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 text-[#D98B4C]" />
              Replay Frame
            </button>
            <button
              type="button"
              onClick={fireClickAnimation}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#F4F0EA] bg-[#181513] hover:bg-[#221E1B] border border-[#F4F0EA]/12 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <MousePointerClick className="w-3.5 h-3.5 text-[#D98B4C]" />
              Test Click
            </button>
            <button
              type="button"
              onClick={() => setShowGuides((g) => !g)}
              title="Toggle composition guides"
              className={`p-1.5 rounded-md border transition-colors cursor-pointer ${
                showGuides
                  ? "bg-[#1F1B18] border-[#C87A3A]/50 text-[#D98B4C]"
                  : "bg-[#181513] border-[#F4F0EA]/12 text-[#A89F93] hover:text-[#F4F0EA]"
              }`}
            >
              <Grid className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Artboard Viewport */}
        <div className="flex-1 flex items-center justify-center p-4 md:p-8 gap-5">
          <div className="w-full max-w-[820px]">
            {/* Top artboard caption */}
            <div className="flex items-center justify-between text-[11px] font-mono text-[#736B61] mb-2 tabular-nums">
              <span>
                {activeFrame.name} · 1280 × 720
              </span>
              <span>
                t = {frameProgress.toFixed(2)} · ease = {easedT.toFixed(2)}
              </span>
            </div>

            {/* Interactive 16:9 Canvas Frame */}
            <button
              type="button"
              onClick={() => {
                if (stageMode === "click") {
                  fireClickAnimation();
                } else {
                  fireClickAnimation();
                }
              }}
              aria-label="Click coffee frame to trigger configured animation"
              className="relative w-full aspect-video rounded-md overflow-hidden border border-[#F4F0EA]/14 bg-[#0E0D0C] shadow-2xl shadow-black/50 text-left cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C87A3A]"
            >
              <div className="absolute inset-0" style={clickStyle}>
                {activeFrame.layers.image && !imgErrorMap[activeFrame.id] ? (
                  <img
                    src={activeFrame.imageUrl}
                    alt={activeFrame.imageAlt}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setImgErrorMap((prev) => ({ ...prev, [activeFrame.id]: true }))
                    }
                    className="w-full h-full object-cover select-none"
                    style={imageStyle}
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#1C1714] to-[#0E0D0C] flex items-center justify-center">
                    <span className="font-display text-2xl text-[#A89F93]">
                      {activeFrame.name}
                    </span>
                  </div>
                )}
              </div>

              {activeFrame.layers.scrim && (
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background: `linear-gradient(180deg, rgba(14,13,12,${(activeFrame.copy.scrimOpacity * 0.32).toFixed(2)}) 0%, rgba(14,13,12,${(activeFrame.copy.scrimOpacity * 0.42).toFixed(2)}) 50%, rgba(14,13,12,${Math.min(0.92, activeFrame.copy.scrimOpacity + 0.28).toFixed(2)}) 100%)`,
                  }}
                />
              )}

              {activeFrame.layers.steam && activeFrame.copy.showSteam && (
                <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                  <div className="steam-drift absolute bottom-[22%] left-[44%] h-36 w-24 rounded-full bg-gradient-to-t from-[#F4F0EA]/14 to-transparent blur-2xl" />
                  <div
                    className="steam-drift absolute bottom-[24%] left-[52%] h-40 w-28 rounded-full bg-gradient-to-t from-[#D98B4C]/12 to-transparent blur-2xl"
                    style={{ animationDelay: "1.5s" }}
                  />
                </div>
              )}

              {/* Subtle Figma-style composition guides */}
              {showGuides && (
                <div className="pointer-events-none absolute inset-0" aria-hidden="true">
                  <div className="absolute inset-8 border border-dashed border-[#F4F0EA]/16" />
                  <div className="absolute top-0 bottom-0 left-1/2 border-l border-[#C87A3A]/20" />
                  <div className="absolute left-0 right-0 top-1/2 border-t border-[#C87A3A]/20" />
                </div>
              )}

              {/* Animated overlay copy */}
              <div className="pointer-events-none absolute inset-0 p-7 md:p-10 flex flex-col justify-end">
                <div
                  className={`max-w-lg flex flex-col ${alignClass}`}
                  style={{
                    opacity: clamp(0.15 + easedT * 0.9, 0, 1),
                    transform: `translate3d(0, ${((1 - easedT) * 20).toFixed(1)}px, 0)`,
                  }}
                >
                  {activeFrame.layers.kicker && (
                    <span className="text-[11px] font-medium tracking-[0.04em] text-[#D98B4C] mb-1.5">
                      {activeFrame.copy.kicker}
                    </span>
                  )}
                  {activeFrame.layers.headline && (
                    <h3 className="font-display text-2xl md:text-4xl font-semibold text-[#F4F0EA] leading-[1.06]">
                      {activeFrame.copy.headline}
                    </h3>
                  )}
                  {activeFrame.layers.note && (
                    <p className="mt-2 text-xs md:text-[13px] text-[#E6E0D6]/82 leading-relaxed line-clamp-2">
                      {activeFrame.copy.note}
                    </p>
                  )}
                </div>
              </div>
            </button>

            {/* Bottom hint / inline scrub */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#A89F93]">
              <span>
                Click directly on the canvas to preview{" "}
                <strong className="text-[#F4F0EA] font-medium">
                  {CLICK_EFFECT_LABELS[activeFrame.clickEffect].label}
                </strong>
              </span>
              <span className="font-mono text-[11px] text-[#736B61] tabular-nums">
                {bezierToCss(activeFrame.bezier)}
              </span>
            </div>
          </div>

          {/* Dedicated Vertical Scroll Simulator when in Scroll Test mode */}
          {stageMode === "scroll" && (
            <div className="hidden sm:flex flex-col items-center gap-2 shrink-0">
              <span className="text-[10px] font-mono text-[#A89F93] tabular-nums">
                {Math.round(frameProgress * 100)}%
              </span>
              <div className="relative h-64 w-8 rounded-full bg-[#161412] border border-[#F4F0EA]/12 flex items-center justify-center">
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.005}
                  value={frameProgress}
                  onChange={(e) => {
                    setIsPlaying(false);
                    setFrameProgress(Number(e.target.value));
                  }}
                  aria-label="Simulate vertical scroll progress"
                  className="w-56 -rotate-90 studio-slider"
                />
              </div>
              <span className="text-[10px] text-[#736B61]">Scroll</span>
            </div>
          )}
        </div>
      </main>

      {/* Right Inspector: Every Frame Options */}
      <aside className="border-t lg:border-t-0 lg:border-l border-[#F4F0EA]/8 bg-[#131110] flex flex-col min-h-0 lg:row-span-2 overflow-y-auto">
        <div className="px-4 py-3.5 border-b border-[#F4F0EA]/8 flex items-center justify-between">
          <span className="text-xs font-medium text-[#F4F0EA]">Frame Inspector</span>
          <button
            type="button"
            onClick={onResetAll}
            className="text-[11px] text-[#A89F93] hover:text-[#F4F0EA] inline-flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Reset All
          </button>
        </div>

        {/* Inspector Tab Switcher */}
        <div className="grid grid-cols-4 border-b border-[#F4F0EA]/8">
          {(
            [
              { id: "motion", label: "Motion" },
              { id: "transform", label: "Transform" },
              { id: "trigger", label: "Trigger" },
              { id: "content", label: "Copy" },
            ] as { id: InspectorTab; label: string }[]
          ).map((tab) => {
            const active = inspectorTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setInspectorTab(tab.id)}
                className={`py-2.5 text-xs font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? "border-[#C87A3A] text-[#F4F0EA]"
                    : "border-transparent text-[#A89F93] hover:text-[#F4F0EA]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="p-4 space-y-5 flex-1">
          {inspectorTab === "motion" && (
            <>
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#A89F93]">Duration</span>
                  <span className="font-mono text-[#F4F0EA] tabular-nums">
                    {activeFrame.durationMs}ms
                  </span>
                </div>
                <input
                  type="range"
                  min={300}
                  max={3500}
                  step={50}
                  value={activeFrame.durationMs}
                  onChange={(e) =>
                    onUpdateFrame(activeFrame.id, (f) => ({
                      ...f,
                      durationMs: Number(e.target.value),
                    }))
                  }
                  className="studio-slider"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#A89F93]">Delay</span>
                  <span className="font-mono text-[#F4F0EA] tabular-nums">
                    {activeFrame.delayMs}ms
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1000}
                  step={20}
                  value={activeFrame.delayMs}
                  onChange={(e) =>
                    onUpdateFrame(activeFrame.id, (f) => ({
                      ...f,
                      delayMs: Number(e.target.value),
                    }))
                  }
                  className="studio-slider"
                />
              </div>

              <div className="pt-2 border-t border-[#F4F0EA]/8">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs font-medium text-[#F4F0EA]">Easing Curve</span>
                  <button
                    type="button"
                    onClick={() =>
                      onApplyEasingToAll(activeFrame.bezier, activeFrame.easingPreset)
                    }
                    className="text-[11px] text-[#D98B4C] hover:text-[#F4F0EA] transition-colors cursor-pointer"
                  >
                    Apply to all
                  </button>
                </div>
                <BezierEditor
                  bezier={activeFrame.bezier}
                  presetId={activeFrame.easingPreset}
                  onChange={(nextBezier, nextPreset) =>
                    onUpdateFrame(activeFrame.id, (f) => ({
                      ...f,
                      bezier: nextBezier,
                      easingPreset: nextPreset,
                    }))
                  }
                />
              </div>
            </>
          )}

          {inspectorTab === "transform" && (
            <>
              <div className="flex items-center gap-1 p-1 bg-[#181513] rounded-md border border-[#F4F0EA]/8">
                <button
                  type="button"
                  onClick={() => {
                    setKeyframeSide("from");
                    setIsPlaying(false);
                    setFrameProgress(0);
                  }}
                  className={`flex-1 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                    keyframeSide === "from"
                      ? "bg-[#C87A3A] text-[#0E0D0C]"
                      : "text-[#A89F93] hover:text-[#F4F0EA]"
                  }`}
                >
                  Start State
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setKeyframeSide("to");
                    setIsPlaying(false);
                    setFrameProgress(1);
                  }}
                  className={`flex-1 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                    keyframeSide === "to"
                      ? "bg-[#C87A3A] text-[#0E0D0C]"
                      : "text-[#A89F93] hover:text-[#F4F0EA]"
                  }`}
                >
                  End State
                </button>
              </div>

              {(
                [
                  { key: "opacity", label: "Opacity", min: 0, max: 1, step: 0.02, unit: "" },
                  { key: "scale", label: "Scale", min: 0.7, max: 1.4, step: 0.01, unit: "×" },
                  { key: "x", label: "Translate X", min: -120, max: 120, step: 2, unit: "px" },
                  { key: "y", label: "Translate Y", min: -120, max: 120, step: 2, unit: "px" },
                  { key: "rotate", label: "Rotate", min: -15, max: 15, step: 0.5, unit: "°" },
                  { key: "blur", label: "Blur", min: 0, max: 14, step: 0.5, unit: "px" },
                  {
                    key: "brightness",
                    label: "Exposure",
                    min: 0.6,
                    max: 1.35,
                    step: 0.02,
                    unit: "",
                  },
                  {
                    key: "clipInset",
                    label: "Aperture Clip",
                    min: 0,
                    max: 35,
                    step: 1,
                    unit: "%",
                  },
                ] as {
                  key: keyof TransformState;
                  label: string;
                  min: number;
                  max: number;
                  step: number;
                  unit: string;
                }[]
              ).map((prop) => {
                const value = activeTransformSet[prop.key];
                return (
                  <div key={prop.key} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#A89F93]">{prop.label}</span>
                      <span className="font-mono text-[#F4F0EA] tabular-nums">
                        {prop.step < 1 ? value.toFixed(2) : Math.round(value)}
                        {prop.unit}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={prop.min}
                      max={prop.max}
                      step={prop.step}
                      value={value}
                      onChange={(e) => updateTransformValue(prop.key, Number(e.target.value))}
                      className="studio-slider"
                    />
                  </div>
                );
              })}
            </>
          )}

          {inspectorTab === "trigger" && (
            <>
              <div className="space-y-2">
                <label className="text-xs font-medium text-[#F4F0EA]">Primary Trigger</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(Object.keys(TRIGGER_MODE_LABELS) as TriggerMode[]).map((mode) => {
                    const active = activeFrame.trigger === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() =>
                          onUpdateFrame(activeFrame.id, (f) => ({ ...f, trigger: mode }))
                        }
                        className={`px-3 py-2 text-xs text-left rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? "bg-[#C87A3A]/15 border-[#C87A3A]/70 text-[#F4F0EA]"
                            : "bg-[#161412] border-[#F4F0EA]/8 text-[#A89F93] hover:text-[#F4F0EA]"
                        }`}
                      >
                        {TRIGGER_MODE_LABELS[mode]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-[#F4F0EA]/8">
                <label className="text-xs font-medium text-[#F4F0EA]">Click-on Animation</label>
                <div className="space-y-1.5">
                  {(Object.keys(CLICK_EFFECT_LABELS) as ClickEffect[]).map((effect) => {
                    const active = activeFrame.clickEffect === effect;
                    return (
                      <button
                        key={effect}
                        type="button"
                        onClick={() => {
                          onUpdateFrame(activeFrame.id, (f) => ({ ...f, clickEffect: effect }));
                          setTimeout(() => fireClickAnimation(), 20);
                        }}
                        className={`w-full px-3 py-2.5 text-left rounded-md border transition-colors cursor-pointer ${
                          active
                            ? "bg-[#C87A3A]/15 border-[#C87A3A]/70 text-[#F4F0EA]"
                            : "bg-[#161412] border-[#F4F0EA]/8 text-[#A89F93] hover:text-[#F4F0EA]"
                        }`}
                      >
                        <p className="text-xs font-medium">{CLICK_EFFECT_LABELS[effect].label}</p>
                        <p className="text-[11px] text-[#736B61] mt-0.5">
                          {CLICK_EFFECT_LABELS[effect].desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3 pt-2 border-t border-[#F4F0EA]/8">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#A89F93]">Parallax Depth</span>
                    <span className="font-mono text-[#F4F0EA] tabular-nums">
                      {activeFrame.parallaxDepth}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={2}
                    value={activeFrame.parallaxDepth}
                    onChange={(e) =>
                      onUpdateFrame(activeFrame.id, (f) => ({
                        ...f,
                        parallaxDepth: Number(e.target.value),
                      }))
                    }
                    className="studio-slider"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#A89F93]">Scroll Start %</span>
                    <input
                      type="number"
                      min={0}
                      max={95}
                      value={activeFrame.scrollStart}
                      onChange={(e) =>
                        onUpdateFrame(activeFrame.id, (f) => ({
                          ...f,
                          scrollStart: clamp(Number(e.target.value), 0, f.scrollEnd - 2),
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#161412] border border-[#F4F0EA]/12 rounded-md text-[#F4F0EA] tabular-nums focus:outline-none focus:border-[#C87A3A]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#A89F93]">Scroll End %</span>
                    <input
                      type="number"
                      min={5}
                      max={100}
                      value={activeFrame.scrollEnd}
                      onChange={(e) =>
                        onUpdateFrame(activeFrame.id, (f) => ({
                          ...f,
                          scrollEnd: clamp(Number(e.target.value), f.scrollStart + 2, 100),
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#161412] border border-[#F4F0EA]/12 rounded-md text-[#F4F0EA] tabular-nums focus:outline-none focus:border-[#C87A3A]"
                    />
                  </label>
                </div>
              </div>
            </>
          )}

          {inspectorTab === "content" && (
            <div className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-xs text-[#A89F93]">Frame Title</span>
                <input
                  type="text"
                  value={activeFrame.name}
                  onChange={(e) =>
                    onUpdateFrame(activeFrame.id, (f) => ({ ...f, name: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-xs bg-[#161412] border border-[#F4F0EA]/12 rounded-md text-[#F4F0EA] focus:outline-none focus:border-[#C87A3A]"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs text-[#A89F93]">Kicker</span>
                <input
                  type="text"
                  value={activeFrame.copy.kicker}
                  onChange={(e) =>
                    onUpdateFrame(activeFrame.id, (f) => ({
                      ...f,
                      copy: { ...f.copy, kicker: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-xs bg-[#161412] border border-[#F4F0EA]/12 rounded-md text-[#F4F0EA] focus:outline-none focus:border-[#C87A3A]"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs text-[#A89F93]">Display Headline</span>
                <textarea
                  rows={2}
                  value={activeFrame.copy.headline}
                  onChange={(e) =>
                    onUpdateFrame(activeFrame.id, (f) => ({
                      ...f,
                      copy: { ...f.copy, headline: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-xs bg-[#161412] border border-[#F4F0EA]/12 rounded-md text-[#F4F0EA] focus:outline-none focus:border-[#C87A3A] resize-none"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs text-[#A89F93]">Tasting Note</span>
                <textarea
                  rows={3}
                  value={activeFrame.copy.note}
                  onChange={(e) =>
                    onUpdateFrame(activeFrame.id, (f) => ({
                      ...f,
                      copy: { ...f.copy, note: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-xs bg-[#161412] border border-[#F4F0EA]/12 rounded-md text-[#F4F0EA] focus:outline-none focus:border-[#C87A3A] resize-none"
                />
              </label>

              <div className="space-y-2">
                <span className="text-xs text-[#A89F93]">Text Alignment</span>
                <div className="grid grid-cols-3 gap-1 p-1 bg-[#181513] rounded-md border border-[#F4F0EA]/8">
                  {(["left", "center", "right"] as const).map((align) => (
                    <button
                      key={align}
                      type="button"
                      onClick={() =>
                        onUpdateFrame(activeFrame.id, (f) => ({
                          ...f,
                          copy: { ...f.copy, align },
                        }))
                      }
                      className={`py-1.5 text-xs capitalize rounded transition-colors cursor-pointer ${
                        activeFrame.copy.align === align
                          ? "bg-[#C87A3A] text-[#0E0D0C] font-medium"
                          : "text-[#A89F93] hover:text-[#F4F0EA]"
                      }`}
                    >
                      {align}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#A89F93]">Scrim Opacity</span>
                  <span className="font-mono text-[#F4F0EA] tabular-nums">
                    {Math.round(activeFrame.copy.scrimOpacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={0.85}
                  step={0.02}
                  value={activeFrame.copy.scrimOpacity}
                  onChange={(e) =>
                    onUpdateFrame(activeFrame.id, (f) => ({
                      ...f,
                      copy: { ...f.copy, scrimOpacity: Number(e.target.value) },
                    }))
                  }
                  className="studio-slider"
                />
              </div>

              <label className="flex items-center justify-between pt-2 border-t border-[#F4F0EA]/8 cursor-pointer">
                <span className="text-xs text-[#F4F0EA]">Ambient Steam Overlay</span>
                <input
                  type="checkbox"
                  checked={activeFrame.copy.showSteam}
                  onChange={(e) =>
                    onUpdateFrame(activeFrame.id, (f) => ({
                      ...f,
                      copy: { ...f.copy, showSteam: e.target.checked },
                    }))
                  }
                  className="accent-[#C87A3A] w-4 h-4 cursor-pointer"
                />
              </label>
            </div>
          )}
        </div>
      </aside>

      {/* Bottom Timeline Scrubber */}
      <section className="border-t border-[#F4F0EA]/8 bg-[#12100F] lg:col-span-2 flex flex-col justify-between px-4 md:px-6 py-3">
        {/* Transport bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const prev = frames[Math.max(0, selectedIndex - 1)];
                if (prev) {
                  onSelectFrame(prev.id);
                  setIsPlaying(false);
                  setFrameProgress(1);
                }
              }}
              aria-label="Previous frame"
              className="p-1.5 rounded text-[#A89F93] hover:text-[#F4F0EA] hover:bg-[#1E1B18] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (!isPlaying && frameProgress >= 0.99) setFrameProgress(0);
                setIsPlaying((p) => !p);
              }}
              aria-label={isPlaying ? "Pause sequence" : "Play sequence"}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#C87A3A] text-[#0E0D0C] hover:bg-[#D98B4C] text-xs font-medium transition-colors cursor-pointer"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5 fill-current" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Play
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                const next = frames[Math.min(frames.length - 1, selectedIndex + 1)];
                if (next) {
                  onSelectFrame(next.id);
                  setIsPlaying(false);
                  setFrameProgress(1);
                }
              }}
              aria-label="Next frame"
              className="p-1.5 rounded text-[#A89F93] hover:text-[#F4F0EA] hover:bg-[#1E1B18] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setLoopEnabled((l) => !l)}
              title="Toggle loop"
              className={`p-1.5 rounded transition-colors cursor-pointer ${
                loopEnabled
                  ? "text-[#D98B4C] bg-[#C87A3A]/15"
                  : "text-[#A89F93] hover:text-[#F4F0EA]"
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
            </button>

            <div className="ml-2 pl-3 border-l border-[#F4F0EA]/10 font-mono text-xs text-[#F4F0EA] tabular-nums">
              {(playheadTimeMs / 1000).toFixed(2)}s{" "}
              <span className="text-[#736B61]">/ {(totalDurationMs / 1000).toFixed(2)}s</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 p-0.5 bg-[#181513] rounded border border-[#F4F0EA]/8">
              {([0.5, 1, 2] as const).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setPlaybackSpeed(spd)}
                  className={`px-2 py-1 text-[11px] font-mono tabular-nums rounded cursor-pointer transition-colors ${
                    playbackSpeed === spd
                      ? "bg-[#F4F0EA]/14 text-[#F4F0EA]"
                      : "text-[#736B61] hover:text-[#F4F0EA]"
                  }`}
                >
                  {spd}×
                </button>
              ))}
            </div>

            <div className="w-32 sm:w-44 flex items-center gap-2">
              <span className="text-[11px] text-[#736B61]">Scrub</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.005}
                value={frameProgress}
                onChange={(e) => {
                  setIsPlaying(false);
                  setFrameProgress(Number(e.target.value));
                }}
                aria-label="Scrub active frame progress"
                className="studio-slider"
              />
            </div>
          </div>
        </div>

        {/* Keyframe Track */}
        <div className="mt-3 flex items-stretch gap-1.5 overflow-x-auto pb-1">
          {frames.map((frame, i) => {
            const active = frame.id === activeFrame.id;
            const widthPct = Math.max(14, (frame.durationMs / Math.max(1, totalDurationMs)) * 100);
            return (
              <button
                key={frame.id}
                type="button"
                onClick={() => {
                  onSelectFrame(frame.id);
                  setIsPlaying(false);
                  setFrameProgress(active ? frameProgress : 0);
                }}
                style={{ flex: `${widthPct} 1 110px` }}
                className={`relative h-14 rounded-md border px-3 py-2 flex flex-col justify-between text-left overflow-hidden transition-colors cursor-pointer ${
                  active
                    ? "bg-[#211C18] border-[#C87A3A]"
                    : "bg-[#181513] border-[#F4F0EA]/10 hover:border-[#F4F0EA]/24"
                }`}
              >
                {/* Playhead fill indicator on active track */}
                {active && (
                  <div
                    className="pointer-events-none absolute top-0 bottom-0 left-0 bg-[#C87A3A]/14 border-r border-[#C87A3A]"
                    style={{ width: `${clamp(frameProgress * 100, 0, 100)}%` }}
                  />
                )}
                <div className="relative z-10 flex items-center justify-between gap-2 text-[11px]">
                  <span
                    className={`font-medium truncate ${
                      active ? "text-[#F4F0EA]" : "text-[#A89F93]"
                    }`}
                  >
                    {String(i + 1).padStart(2, "0")} · {frame.name.replace(/^\d+\.\s*/, "")}
                  </span>
                  <span className="font-mono text-[#736B61] tabular-nums shrink-0">
                    {frame.durationMs}ms
                  </span>
                </div>
                <div className="relative z-10 flex items-center justify-between">
                  <span className="w-2 h-2 rotate-45 bg-[#C87A3A] block" aria-hidden="true" />
                  <span className="text-[10px] text-[#736B61] truncate px-2">
                    {frame.easingPreset}
                  </span>
                  <span
                    className={`w-2 h-2 rotate-45 block ${
                      active ? "bg-[#F4F0EA]" : "bg-[#F4F0EA]/40"
                    }`}
                    aria-hidden="true"
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
