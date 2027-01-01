import React, { useState } from "react";
import { AlertCircle, Download, Film, Loader2 } from "lucide-react";
import type { MotionFrame } from "../types/motion";

interface VideoStudioViewProps {
  frames: MotionFrame[];
  onOpenExport: () => void;
}

const PROMPT_SUGGESTIONS = [
  "Slow-motion macro shot of golden espresso streaming from a brushed steel portafilter into a matte black stoneware cup, soft rising steam curls, dark obsidian lighting, subtle dolly push-in.",
  "Whole roasted coffee beans cascading downward in graceful slow motion above volcanic slate stone, warm copper rim lighting, shallow depth of field.",
  "Precision matte black gooseneck kettle pouring hot water in a gentle spiral over blooming coffee grounds inside a dark ceramic dripper, luminous steam rising.",
];

export const VideoStudioView: React.FC<VideoStudioViewProps> = ({ frames, onOpenExport }) => {
  const [prompt, setPrompt] = useState(PROMPT_SUGGESTIONS[0]);
  const [aspectRatio, setAspectRatio] = useState<"16:9" | "9:16">("16:9");
  const [duration, setDuration] = useState<"4s" | "6s" | "8s" | "10s">("6s");
  const [resolution, setResolution] = useState<"720p" | "1080p">("720p");
  const [referenceFrameId, setReferenceFrameId] = useState<string>(frames[0]?.id ?? "");

  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [videoMeta, setVideoMeta] = useState<{
    aspectRatio: string;
    duration: string;
    resolution: string;
  } | null>(null);

  const selectedReference = frames.find((f) => f.id === referenceFrameId) ?? null;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setVideoSrc(null);
    setVideoMeta(null);
    setIsGenerating(true);

    try {
      const response = await fetch("/api/generate-video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          aspectRatio,
          duration,
          resolution,
          referenceImageUrl: selectedReference?.imageUrl ?? "",
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        data?: string | null;
        uri?: string | null;
        mimeType?: string;
        aspectRatio?: string;
        duration?: string;
        resolution?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error || `Request failed with status ${response.status}.`);
      }

      if (payload.data) {
        const mime = payload.mimeType || "video/mp4";
        setVideoSrc(`data:${mime};base64,${payload.data}`);
      } else if (payload.uri) {
        setVideoSrc(payload.uri);
      } else {
        throw new Error("The video endpoint returned no playable media.");
      }

      setVideoMeta({
        aspectRatio: payload.aspectRatio || aspectRatio,
        duration: payload.duration || duration,
        resolution: payload.resolution || resolution,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Unable to generate video at this time.";
      setError(message);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-6 md:px-12 py-10 md:py-14">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#F4F0EA]/8">
        <div>
          <p className="text-xs font-medium text-[#D98B4C] mb-2">Text-to-Video Generation</p>
          <h1
            className="font-display font-semibold text-[#F4F0EA] leading-[1.06]"
            style={{ fontSize: "clamp(2.25rem, 3.8vw, 3.25rem)", textWrap: "balance" }}
          >
            Generate cinematic coffee video loops
          </h1>
          <p className="mt-3 text-sm text-[#A89F93] max-w-[62ch]">
            Direct a motion prompt with an optional starting coffee frame in 16:9 landscape or 9:16 vertical format. Requires a paid billing-enabled API key in Settings &gt; Secrets.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenExport}
          className="px-4 py-2 text-xs font-medium text-[#F4F0EA] bg-[#161412] hover:bg-[#1E1B18] border border-[#F4F0EA]/14 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Export Browser .webm Instead
        </button>
      </div>

      <div className="mt-10 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] gap-10 items-start">
        <form onSubmit={handleGenerate} className="space-y-6">
          <div className="space-y-2">
            <label htmlFor="video-prompt" className="block text-xs font-medium text-[#F4F0EA]">
              Motion Prompt
            </label>
            <textarea
              id="video-prompt"
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describe the camera move, pour speed, lighting, and atmosphere..."
              className="w-full px-3.5 py-3 text-sm bg-[#161412] border border-[#F4F0EA]/12 rounded-md text-[#F4F0EA] placeholder:text-[#736B61] focus:outline-none focus:border-[#C87A3A] resize-none leading-relaxed"
            />
            <div className="flex flex-wrap gap-2 pt-1">
              {PROMPT_SUGGESTIONS.map((s, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setPrompt(s)}
                  className="text-xs text-[#A89F93] hover:text-[#D98B4C] underline underline-offset-4 decoration-[#F4F0EA]/16 cursor-pointer"
                >
                  Preset {idx + 1}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-2">
              <span className="block text-xs text-[#A89F93]">Aspect Ratio</span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#161412] rounded-md border border-[#F4F0EA]/10">
                {(["16:9", "9:16"] as const).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setAspectRatio(ratio)}
                    className={`py-1.5 text-xs font-mono tabular-nums rounded cursor-pointer transition-colors ${
                      aspectRatio === ratio
                        ? "bg-[#C87A3A] text-[#0E0D0C] font-medium"
                        : "text-[#A89F93] hover:text-[#F4F0EA]"
                    }`}
                  >
                    {ratio}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs text-[#A89F93]">Duration</span>
              <div className="grid grid-cols-4 gap-1 p-1 bg-[#161412] rounded-md border border-[#F4F0EA]/10">
                {(["4s", "6s", "8s", "10s"] as const).map((dur) => (
                  <button
                    key={dur}
                    type="button"
                    onClick={() => setDuration(dur)}
                    className={`py-1.5 text-xs font-mono tabular-nums rounded cursor-pointer transition-colors ${
                      duration === dur
                        ? "bg-[#C87A3A] text-[#0E0D0C] font-medium"
                        : "text-[#A89F93] hover:text-[#F4F0EA]"
                    }`}
                  >
                    {dur}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs text-[#A89F93]">Resolution</span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#161412] rounded-md border border-[#F4F0EA]/10">
                {(["720p", "1080p"] as const).map((res) => (
                  <button
                    key={res}
                    type="button"
                    onClick={() => setResolution(res)}
                    className={`py-1.5 text-xs font-mono tabular-nums rounded cursor-pointer transition-colors ${
                      resolution === res
                        ? "bg-[#C87A3A] text-[#0E0D0C] font-medium"
                        : "text-[#A89F93] hover:text-[#F4F0EA]"
                    }`}
                  >
                    {res}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs text-[#A89F93]">Optional Starting Frame</span>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              <button
                type="button"
                onClick={() => setReferenceFrameId("")}
                className={`h-14 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                  referenceFrameId === ""
                    ? "bg-[#C87A3A]/15 border-[#C87A3A] text-[#F4F0EA]"
                    : "bg-[#161412] border-[#F4F0EA]/10 text-[#A89F93] hover:text-[#F4F0EA]"
                }`}
              >
                Text only
              </button>
              {frames.slice(0, 5).map((f) => {
                const active = referenceFrameId === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setReferenceFrameId(f.id)}
                    title={f.name}
                    className={`relative h-14 rounded-md overflow-hidden border transition-colors cursor-pointer ${
                      active ? "border-[#C87A3A]" : "border-[#F4F0EA]/10 opacity-75 hover:opacity-100"
                    }`}
                  >
                    <img
                      src={f.imageUrl}
                      alt={f.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={isGenerating || !prompt.trim()}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-[#C87A3A] text-[#0E0D0C] hover:bg-[#D98B4C] disabled:opacity-50 rounded-md transition-colors cursor-pointer"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Generating Video...
              </>
            ) : (
              <>
                <Film className="w-4 h-4" />
                Generate Video
              </>
            )}
          </button>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-md border border-[#C87A3A]/40 bg-[#1B1512] p-4 text-xs text-[#E6E0D6] leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 text-[#D98B4C] shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <p>{error}</p>
                <p className="text-[#A89F93]">
                  You can still export your custom coffee animation as a real 720p{" "}
                  <button
                    type="button"
                    onClick={onOpenExport}
                    className="text-[#D98B4C] underline underline-offset-2 hover:text-[#F4F0EA] cursor-pointer"
                  >
                    .webm video in Export Studio
                  </button>{" "}
                  with zero API key required.
                </p>
              </div>
            </div>
          )}
        </form>

        {/* Output Preview */}
        <div className="space-y-3">
          <div
            className={`w-full rounded-md overflow-hidden border border-[#F4F0EA]/12 bg-[#141210] flex items-center justify-center mx-auto ${
              aspectRatio === "9:16" ? "max-w-[340px] aspect-[9/16]" : "aspect-video"
            }`}
          >
            {isGenerating ? (
              <div className="p-8 text-center space-y-3">
                <Loader2 className="w-6 h-6 text-[#D98B4C] animate-spin mx-auto" />
                <p className="text-sm text-[#F4F0EA]">Rendering {duration} video...</p>
                <p className="text-xs text-[#A89F93]">
                  {aspectRatio} · {resolution}
                </p>
              </div>
            ) : videoSrc ? (
              <video
                src={videoSrc}
                controls
                autoPlay
                loop
                playsInline
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="relative w-full h-full">
                {selectedReference ? (
                  <img
                    src={selectedReference.imageUrl}
                    alt={selectedReference.imageAlt}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover opacity-50"
                  />
                ) : (
                  <div className="w-full h-full bg-[#141210]" />
                )}
                <div className="absolute inset-0 bg-[#0E0D0C]/50 flex flex-col items-center justify-center p-6 text-center">
                  <p className="font-display text-2xl text-[#F4F0EA]">
                    {aspectRatio} Output Stage
                  </p>
                  <p className="mt-1.5 text-xs text-[#A89F93]">
                    {selectedReference
                      ? `Reference frame: ${selectedReference.name}`
                      : "Text-only video prompt"}
                  </p>
                </div>
              </div>
            )}
          </div>

          {videoSrc && videoMeta && (
            <div className="flex items-center justify-between text-xs text-[#A89F93]">
              <span className="tabular-nums">
                {videoMeta.aspectRatio} · {videoMeta.duration} · {videoMeta.resolution}
              </span>
              <a
                href={videoSrc}
                download="kova-generated-coffee.mp4"
                className="inline-flex items-center gap-1.5 text-[#D98B4C] hover:text-[#F4F0EA]"
              >
                <Download className="w-3.5 h-3.5" />
                Download Video
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
