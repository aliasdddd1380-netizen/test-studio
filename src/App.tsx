import { useEffect, useState } from "react";
import type { CubicBezier, EasingPresetId, MotionFrame, ViewMode } from "./types/motion";
import { DEFAULT_FRAMES } from "./data/defaultFrames";
import { ScrollStoryView } from "./components/ScrollStoryView";
import { FrameStudioView } from "./components/FrameStudioView";
import { ExportStudioView } from "./components/ExportStudioView";
import { VideoStudioView } from "./components/VideoStudioView";
import { PreviewOverlay } from "./components/PreviewOverlay";

const STORAGE_KEY = "kova-motion-frames-v1";

function loadInitialFrames(): MotionFrame[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_FRAMES;
    const parsed = JSON.parse(raw) as MotionFrame[];
    if (Array.isArray(parsed) && parsed.length > 0 && parsed[0]?.imageUrl) {
      return parsed;
    }
  } catch {
    // Ignore storage parse failures
  }
  return DEFAULT_FRAMES;
}

const NAV_ITEMS: { id: ViewMode; label: string }[] = [
  { id: "scroll", label: "Scroll Story" },
  { id: "studio", label: "Frame Studio" },
  { id: "export", label: "Motion Export" },
  { id: "video", label: "Video Studio" },
];

export default function App() {
  const [view, setView] = useState<ViewMode>("scroll");
  const [frames, setFrames] = useState<MotionFrame[]>(loadInitialFrames);
  const [selectedFrameId, setSelectedFrameId] = useState<string>(
    () => loadInitialFrames()[0]?.id ?? DEFAULT_FRAMES[0].id,
  );
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(frames));
    } catch {
      // Ignore quota errors
    }
  }, [frames]);

  const handleUpdateFrame = (id: string, updater: (frame: MotionFrame) => MotionFrame) => {
    setFrames((prev) => prev.map((f) => (f.id === id ? updater(f) : f)));
  };

  const handleApplyEasingToAll = (bezier: CubicBezier, presetId: EasingPresetId) => {
    setFrames((prev) =>
      prev.map((f) => ({
        ...f,
        bezier: { ...bezier },
        easingPreset: presetId,
      })),
    );
  };

  const handleDuplicateFrame = (id: string) => {
    setFrames((prev) => {
      const idx = prev.findIndex((f) => f.id === id);
      if (idx === -1) return prev;
      const source = prev[idx];
      const copy: MotionFrame = {
        ...source,
        id: `${source.id}-copy-${Date.now()}`,
        name: `${source.name} (Copy)`,
        from: { ...source.from },
        to: { ...source.to },
        bezier: { ...source.bezier },
        copy: { ...source.copy },
        layers: { ...source.layers },
      };
      const next = [...prev.slice(0, idx + 1), copy, ...prev.slice(idx + 1)].map((f, i) => ({
        ...f,
        index: i + 1,
      }));
      setSelectedFrameId(copy.id);
      return next;
    });
  };

  const handleDeleteFrame = (id: string) => {
    setFrames((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((f) => f.id !== id).map((f, i) => ({ ...f, index: i + 1 }));
      if (selectedFrameId === id) {
        setSelectedFrameId(next[0].id);
      }
      return next;
    });
  };

  const handleMoveFrame = (id: string, dir: -1 | 1) => {
    setFrames((prev) => {
      const idx = prev.findIndex((f) => f.id === id);
      const target = idx + dir;
      if (idx === -1 || target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next.map((f, i) => ({ ...f, index: i + 1 }));
    });
  };

  const handleResetAll = () => {
    setFrames(DEFAULT_FRAMES);
    setSelectedFrameId(DEFAULT_FRAMES[0].id);
  };

  const handleEditFrame = (frameId: string) => {
    setSelectedFrameId(frameId);
    setView("studio");
    window.scrollTo({ top: 0, behavior: "auto" });
  };

  return (
    <div className="min-h-screen bg-[#0E0D0C] text-[#F4F0EA] flex flex-col">
      {/* Top Bar Contract: exactly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 h-16 bg-[#0E0D0C]/92 backdrop-blur-md border-b border-[#F4F0EA]/8 px-6 md:px-10 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => {
            setView("scroll");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          className="font-display text-2xl font-semibold tracking-tight text-[#F4F0EA] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Kova Roasters
        </button>

        {/* Zone 2: 4 clean single-line text nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setView(item.id);
                  window.scrollTo({ top: 0, behavior: "auto" });
                }}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active ? "text-[#F4F0EA]" : "text-[#A89F93] hover:text-[#F4F0EA]"
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 -bottom-[21px] h-[2px] bg-[#C87A3A]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action button */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="px-4 py-2 text-xs font-medium bg-[#C87A3A] text-[#0E0D0C] hover:bg-[#D98B4C] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Preview Motion
          </button>
        </div>
      </header>

      {/* Compact mobile navigation row only below md */}
      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden items-center gap-1 overflow-x-auto px-4 py-2 bg-[#131110] border-b border-[#F4F0EA]/8"
      >
        {NAV_ITEMS.map((item) => {
          const active = view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setView(item.id);
                window.scrollTo({ top: 0, behavior: "auto" });
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 cursor-pointer ${
                active ? "bg-[#C87A3A] text-[#0E0D0C]" : "text-[#A89F93]"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Active view */}
      <div className="flex-1">
        {view === "scroll" && (
          <ScrollStoryView
            frames={frames}
            onEditFrame={handleEditFrame}
            onOpenStudio={() => {
              setView("studio");
              window.scrollTo({ top: 0, behavior: "auto" });
            }}
            onOpenExport={() => {
              setView("export");
              window.scrollTo({ top: 0, behavior: "auto" });
            }}
          />
        )}

        {view === "studio" && (
          <FrameStudioView
            frames={frames}
            selectedFrameId={selectedFrameId}
            onSelectFrame={setSelectedFrameId}
            onUpdateFrame={handleUpdateFrame}
            onApplyEasingToAll={handleApplyEasingToAll}
            onDuplicateFrame={handleDuplicateFrame}
            onDeleteFrame={handleDeleteFrame}
            onMoveFrame={handleMoveFrame}
            onResetAll={handleResetAll}
          />
        )}

        {view === "export" && (
          <ExportStudioView
            frames={frames}
            onOpenStudio={() => {
              setView("studio");
              window.scrollTo({ top: 0, behavior: "auto" });
            }}
          />
        )}

        {view === "video" && (
          <VideoStudioView
            frames={frames}
            onOpenExport={() => {
              setView("export");
              window.scrollTo({ top: 0, behavior: "auto" });
            }}
          />
        )}
      </div>

      {previewOpen && (
        <PreviewOverlay frames={frames} onClose={() => setPreviewOpen(false)} />
      )}
    </div>
  );
}
