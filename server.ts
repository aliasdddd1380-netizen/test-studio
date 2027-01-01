import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === "production";

// Shared v1beta client for Omni Flash video generation
const mediaBetaAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    timeout: 300_000,
    headers: { "User-Agent": "aistudio-build" },
  },
});

const ALLOWED_ASPECT_RATIOS = new Set(["16:9", "9:16"]);
const ALLOWED_RESOLUTIONS = new Set(["360p", "720p", "1080p", "4k"]);
const ALLOWED_DURATIONS = new Set([
  "3s", "4s", "5s", "6s", "7s", "8s", "9s", "10s", "11s", "12s", "13s", "14s", "15s",
]);

function resolveLocalAssetPath(assetUrl: string): string | null {
  if (!assetUrl || !assetUrl.startsWith("/src/assets/images/")) {
    return null;
  }
  const safeName = path.basename(assetUrl);
  if (!/^[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp)$/.test(safeName)) {
    return null;
  }
  const fullPath = path.resolve(__dirname, "src/assets/images", safeName);
  const assetsRoot = path.resolve(__dirname, "src/assets/images");
  if (!fullPath.startsWith(assetsRoot + path.sep)) {
    return null;
  }
  return fs.existsSync(fullPath) ? fullPath : null;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "15mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.post("/api/generate-video", async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(403).json({
          error:
            "No GEMINI_API_KEY is configured on the server. Add a paid billing-enabled API key in Settings > Secrets to generate video clips.",
          code: "MISSING_API_KEY",
        });
      }

      const rawPrompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
      if (!rawPrompt) {
        return res.status(400).json({ error: "Please provide a video motion prompt." });
      }
      if (rawPrompt.length > 2000) {
        return res.status(400).json({ error: "Prompt must be under 2000 characters." });
      }

      const aspectRatio = ALLOWED_ASPECT_RATIOS.has(req.body?.aspectRatio)
        ? (req.body.aspectRatio as "16:9" | "9:16")
        : "16:9";
      const resolution = ALLOWED_RESOLUTIONS.has(req.body?.resolution)
        ? (req.body.resolution as "360p" | "720p" | "1080p" | "4k")
        : "720p";
      const duration = ALLOWED_DURATIONS.has(req.body?.duration)
        ? (req.body.duration as string)
        : "6s";

      const referenceImageUrl =
        typeof req.body?.referenceImageUrl === "string" ? req.body.referenceImageUrl.trim() : "";

      let inputPayload:
        | string
        | Array<
            | { type: "image"; mime_type: string; data: string }
            | { type: "text"; text: string }
          > = rawPrompt;

      if (referenceImageUrl) {
        const localFile = resolveLocalAssetPath(referenceImageUrl);
        if (localFile) {
          const buffer = fs.readFileSync(localFile);
          const ext = path.extname(localFile).toLowerCase();
          const mimeType = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
          inputPayload = [
            {
              type: "image",
              mime_type: mimeType,
              data: buffer.toString("base64"),
            },
            {
              type: "text",
              text: rawPrompt,
            },
          ];
        }
      }

      const interaction = await mediaBetaAi.interactions.create(
        {
          model: "gemini-omni-1.2-flash",
          input: inputPayload,
          background: false,
          store: false,
          stream: false,
          response_format: {
            type: "video",
            aspect_ratio: aspectRatio,
            duration,
            resolution,
          },
        },
        { timeout: 300_000 },
      );

      const videoPart = interaction.output_video;
      if (!videoPart || (!videoPart.data && !videoPart.uri)) {
        return res.status(502).json({
          error: `Video generation completed without video output (status: ${interaction.status ?? "unknown"}).`,
        });
      }

      const mimeType = videoPart.mime_type || "video/mp4";
      return res.json({
        mimeType,
        data: videoPart.data ?? null,
        uri: videoPart.uri ?? null,
        aspectRatio,
        duration,
        resolution,
      });
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string; code?: string };
      const message = errorObj?.message || "Video generation request failed.";
      const status =
        typeof errorObj?.status === "number" && errorObj.status >= 400 && errorObj.status < 600
          ? errorObj.status
          : 500;

      const isQuotaOrBilling =
        status === 429 ||
        status === 403 ||
        /RESOURCE_EXHAUSTED|PERMISSION_DENIED|billing|paid|quota/i.test(message);

      return res.status(status).json({
        error: isQuotaOrBilling
          ? `${message} Video generation with gemini-omni-1.2-flash requires a paid billing-enabled API key in Settings > Secrets.`
          : message,
        code: isQuotaOrBilling ? "PAID_KEY_REQUIRED" : errorObj?.code || "VIDEO_GENERATION_FAILED",
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.use("/src/assets", express.static(path.resolve(distPath, "src/assets")));
    app.get("*", (_req, res) => {
      res.sendFile(path.resolve(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Kova Motion Studio listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
