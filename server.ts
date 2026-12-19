import express from "express";
import path from "path";
import { GoogleGenAI } from "@google/genai";

const ALLOWED_MODELS = new Set([
  "gemini-3.1-flash-lite",
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
]);

const ALLOWED_MIME_TYPES = new Set(["application/json", "text/plain"]);
const MAX_CONTENTS_LENGTH = 20000;
const MAX_SYSTEM_INSTRUCTION_LENGTH = 2000;

// Lightweight per-IP sliding-window rate limiter (60 requests / minute)
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 60;
const ipRequestTimestamps = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const recent = (ipRequestTimestamps.get(ip) || []).filter((ts) => ts > windowStart);

  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    ipRequestTimestamps.set(ip, recent);
    return true;
  }

  recent.push(now);
  ipRequestTimestamps.set(ip, recent);

  // Prevent unbounded map growth
  if (ipRequestTimestamps.size > 1000) {
    for (const [key, timestamps] of ipRequestTimestamps.entries()) {
      if (timestamps.length === 0 || timestamps[timestamps.length - 1] <= windowStart) {
        ipRequestTimestamps.delete(key);
      }
    }
  }

  return false;
}

function validateGenerateBody(body: unknown): {
  error?: string;
  model?: string;
  contents?: string;
  config?: Record<string, unknown>;
} {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Invalid request payload" };
  }

  const { model, contents, systemInstruction, config } = body as Record<string, unknown>;

  const resolvedModel = typeof model === "string" && model.trim() ? model.trim() : "gemini-3.1-flash-lite";
  if (!ALLOWED_MODELS.has(resolvedModel)) {
    return { error: "Unsupported model requested" };
  }

  if (typeof contents !== "string" || contents.trim().length === 0) {
    return { error: "Prompt contents must be a non-empty string" };
  }
  if (contents.length > MAX_CONTENTS_LENGTH) {
    return { error: "Prompt contents exceed maximum allowed length" };
  }

  const sanitizedConfig: Record<string, unknown> = {};

  if (systemInstruction !== undefined) {
    if (typeof systemInstruction !== "string" || systemInstruction.length > MAX_SYSTEM_INSTRUCTION_LENGTH) {
      return { error: "Invalid system instruction" };
    }
    sanitizedConfig.systemInstruction = systemInstruction;
  }

  if (config !== undefined) {
    if (typeof config !== "object" || config === null || Array.isArray(config)) {
      return { error: "Invalid config object" };
    }
    const rawConfig = config as Record<string, unknown>;

    if (rawConfig.responseMimeType !== undefined) {
      if (typeof rawConfig.responseMimeType !== "string" || !ALLOWED_MIME_TYPES.has(rawConfig.responseMimeType)) {
        return { error: "Unsupported responseMimeType" };
      }
      sanitizedConfig.responseMimeType = rawConfig.responseMimeType;
    }

    if (rawConfig.tools !== undefined) {
      if (
        !Array.isArray(rawConfig.tools) ||
        rawConfig.tools.length > 1 ||
        !rawConfig.tools.every(
          (tool) =>
            tool &&
            typeof tool === "object" &&
            !Array.isArray(tool) &&
            Object.keys(tool).length === 1 &&
            "googleSearch" in tool
        )
      ) {
        return { error: "Unsupported tools configuration" };
      }
      sanitizedConfig.tools = [{ googleSearch: {} }];
    }
  }

  return {
    model: resolvedModel,
    contents,
    config: sanitizedConfig,
  };
}

async function startServer() {
  const app = express();
  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

  app.set("trust proxy", 1);
  app.use(express.json({ limit: "32kb" }));

  app.post("/api/generate", async (req, res) => {
    try {
      const clientIp = req.ip || req.socket.remoteAddress || "unknown";
      if (isRateLimited(clientIp)) {
        return res.status(429).json({ error: "Too many requests. Please try again shortly." });
      }

      const validated = validateGenerateBody(req.body);
      if (validated.error) {
        return res.status(400).json({ error: validated.error });
      }

      const keys = [process.env.GEMINI_API_KEY, process.env.VITE_GEMINI_API_KEY, process.env.API_KEY];
      const apiKey = keys.find((k) => k && k !== "MY_GEMINI_API_KEY" && k !== "your_gemini_api_key_here");

      if (!apiKey) {
        return res.status(503).json({ error: "Service temporarily unavailable" });
      }

      const ai = new GoogleGenAI({ apiKey });
      const response = await ai.models.generateContent({
        model: validated.model!,
        contents: validated.contents!,
        config: validated.config,
      });

      res.json({
        text: response.text ?? "",
        candidates: response.candidates ?? [],
      });
    } catch (error: any) {
      console.error("Error generating content:", error);
      res.status(500).json({ error: "Failed to generate content" });
    }
  });

  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    console.error("Express error:", err);
    if (err?.type === "entity.too.large") {
      return res.status(413).json({ error: "Request payload too large" });
    }
    res.status(err.status || 500).json({ error: "Internal Server Error" });
  });

  // Catch-all for API routes to prevent SPA fallback from serving HTML
  app.use("/api", (req, res) => {
    res.status(404).json({ error: "API route not found" });
  });

  if (process.env.NODE_ENV !== "production") {
    const viteModule = await import("vite");
    const vite = await viteModule.createServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.use((req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
