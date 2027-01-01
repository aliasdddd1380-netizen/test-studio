import React, { useMemo, useState } from "react";
import { Check, Copy, Download, Film, FileCode2 } from "lucide-react";
import type { MotionFrame } from "../types/motion";
import {
  generateCssKeyframes,
  generateFramerMotionCode,
  generateJsonSpec,
  generateScrollTimelineCss,
  recordSequenceToWebm,
} from "../utils/motionMath";

interface ExportStudioViewProps {
  frames: MotionFrame[];
  onOpenStudio: () => void;
}

type CodeFormat = "css" | "scroll-css" | "framer" | "json";

const FORMAT_META: Record<CodeFormat, { label: string; filename: string; mime: string }> = {
  css: {
    label: "CSS Keyframes",
    filename: "kova-motion-keyframes.css",
    mime: "text/css",
  },
  "scroll-css": {
    label: "Scroll Timeline CSS",
    filename: "kova-scroll-timeline.css",
    mime: "text/css",
  },
  framer: {
    label: "Framer Motion",
    filename: "coffeeMotionFrames.tsx",
    mime: "text/typescript",
  },
  json: {
    label: "Motion JSON",
    filename: "kova-motion-spec.json",
    mime: "application/json",
  },
};

export const ExportStudioView: React.FC<ExportStudioViewProps> = ({ frames, onOpenStudio }) => {
  const [format, setFormat] = useState<CodeFormat>("css");
  const [copied, setCopied] = useState(false);

  // Canvas WebM recording state
  const [isRecording, setIsRecording] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [progressLabel, setProgressLabel] = useState("");
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordError, setRecordError] = useState<string | null>(null);

  const code = useMemo(() => {
    switch (format) {
      case "css":
        return generateCssKeyframes(frames);
      case "scroll-css":
        return generateScrollTimelineCss(frames);
      case "framer":
        return generateFramerMotionCode(frames);
      case "json":
        return generateJsonSpec(frames);
    }
  }, [format, frames]);

  const totalDurationSec = useMemo(
    () => (frames.reduce((sum, f) => sum + f.durationMs, 0) / 1000).toFixed(2),
    [frames],
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadCode = () => {
    const meta = FORMAT_META[format];
    const blob = new Blob([code], { type: meta.mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = meta.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRecordWebm = async () => {
    setRecordError(null);
    setIsRecording(true);
    setProgressPct(2);
    setProgressLabel("Preparing canvas encoder...");
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }

    try {
      const blob = await recordSequenceToWebm(frames, {
        fps: 30,
        width: 1280,
        height: 720,
        onProgress: (pct, label) => {
          setProgressPct(pct);
          setProgressLabel(label);
        },
      });
      const url = URL.createObjectURL(blob);
      setRecordedUrl(url);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not export WebM video.";
      setRecordError(msg);
    } finally {
      setIsRecording(false);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-6 md:px-12 py-10 md:py-14 space-y-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#F4F0EA]/8">
        <div>
          <p className="text-xs font-medium text-[#D98B4C] mb-2">Production Handoff</p>
          <h1
            className="font-display font-semibold text-[#F4F0EA] leading-[1.06]"
            style={{ fontSize: "clamp(2.25rem, 3.8vw, 3.25rem)", textWrap: "balance" }}
          >
            Export keyframes, scroll CSS, and video
          </h1>
          <p className="mt-3 text-sm text-[#A89F93] max-w-[60ch]">
            Every easing handle, delay, scale transform, and scroll range you customized across{" "}
            {frames.length} frames ({totalDurationSec}s total) compiles cleanly below.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenStudio}
          className="px-4 py-2 text-xs font-medium text-[#F4F0EA] bg-[#161412] hover:bg-[#1E1B18] border border-[#F4F0EA]/14 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Back to Frame Studio
        </button>
      </div>

      {/* Render downloadable WebM sequence right in the browser */}
      <section className="grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] gap-8 items-start pb-12 border-b border-[#F4F0EA]/8">
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-medium text-[#F4F0EA]">
            <Film className="w-4 h-4 text-[#D98B4C]" />
            Render Animated Sequence (.webm)
          </div>
          <p className="text-sm text-[#A89F93] leading-relaxed max-w-[58ch]">
            Renders all {frames.length} coffee photographs with their exact easing curves, scrims, and typography directly in your browser at 1280 × 720, 30 fps. No external server or paid key required.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleRecordWebm}
              disabled={isRecording}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#C87A3A] text-[#0E0D0C] hover:bg-[#D98B4C] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <Film className="w-4 h-4" />
              {isRecording ? "Rendering Video..." : "Export WebM Video"}
            </button>

            {recordedUrl && (
              <a
                href={recordedUrl}
                download="kova-coffee-motion.webm"
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#F4F0EA] bg-[#161412] hover:bg-[#1E1B18] border border-[#F4F0EA]/16 rounded-md transition-colors whitespace-nowrap"
              >
                <Download className="w-4 h-4 text-[#D98B4C]" />
                Download .webm
              </a>
            )}
          </div>

          {isRecording && (
            <div className="pt-2 space-y-2 max-w-md">
              <div className="flex items-center justify-between text-xs text-[#A89F93]">
                <span>{progressLabel}</span>
                <span className="font-mono tabular-nums text-[#F4F0EA]">{progressPct}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-[#F4F0EA]/10 overflow-hidden">
                <div
                  className="h-full bg-[#C87A3A] transition-all duration-150"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}

          {recordError && (
            <p className="text-xs text-[#E5987E] pt-1">{recordError}</p>
          )}
        </div>

        <div className="rounded-md overflow-hidden border border-[#F4F0EA]/12 bg-[#141210] aspect-video flex items-center justify-center">
          {recordedUrl ? (
            <video
              src={recordedUrl}
              controls
              autoPlay
              loop
              muted
              playsInline
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="relative w-full h-full">
              <img
                src={frames[0]?.imageUrl}
                alt={frames[0]?.imageAlt ?? "Preview frame"}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover opacity-55"
              />
              <div className="absolute inset-0 bg-[#0E0D0C]/55 flex flex-col items-center justify-center p-6 text-center">
                <p className="font-display text-2xl text-[#F4F0EA]">1280 × 720 · 30 fps</p>
                <p className="mt-1.5 text-xs text-[#A89F93]">
                  Click Export WebM Video to render your {totalDurationSec}s coffee sequence
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Code Export Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm font-medium text-[#F4F0EA]">
            <FileCode2 className="w-4 h-4 text-[#D98B4C]" />
            Motion Specification Code
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-[#161412] rounded-md border border-[#F4F0EA]/8">
              {(Object.keys(FORMAT_META) as CodeFormat[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFormat(key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    format === key
                      ? "bg-[#C87A3A] text-[#0E0D0C]"
                      : "text-[#A89F93] hover:text-[#F4F0EA]"
                  }`}
                >
                  {FORMAT_META[key].label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#F4F0EA] bg-[#161412] hover:bg-[#1E1B18] border border-[#F4F0EA]/14 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#D98B4C]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? "Copied" : "Copy"}
            </button>

            <button
              type="button"
              onClick={handleDownloadCode}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#F4F0EA] bg-[#161412] hover:bg-[#1E1B18] border border-[#F4F0EA]/14 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download
            </button>
          </div>
        </div>

        <pre className="rounded-md bg-[#12100F] border border-[#F4F0EA]/10 p-5 overflow-x-auto max-h-[460px] text-xs leading-relaxed font-mono text-[#E6E0D6]">
          <code>{code}</code>
        </pre>
      </section>
    </div>
  );
};
