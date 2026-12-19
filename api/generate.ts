import { GoogleGenAI } from "@google/genai";

const ALLOWED_MODELS = new Set([
  "gemini-3.1-flash-lite",
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
]);

const ALLOWED_MIME_TYPES = new Set(["application/json", "text/plain"]);
const MAX_CONTENTS_LENGTH = 20000;
const MAX_SYSTEM_INSTRUCTION_LENGTH = 2000;

export default async function handler(req: any, res: any) {
  if (req.method === "OPTIONS") {
    res.status(200).end();
    return;
  }

  if (req.method !== "POST") {
    res.status(405).json({ error: "Method Not Allowed" });
    return;
  }

  try {
    const body = req.body;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return res.status(400).json({ error: "Invalid request payload" });
    }

    const { model, contents, systemInstruction, config } = body;
    const resolvedModel = typeof model === "string" && model.trim() ? model.trim() : "gemini-3.1-flash-lite";
    if (!ALLOWED_MODELS.has(resolvedModel)) {
      return res.status(400).json({ error: "Unsupported model requested" });
    }

    if (typeof contents !== "string" || contents.trim().length === 0 || contents.length > MAX_CONTENTS_LENGTH) {
      return res.status(400).json({ error: "Invalid prompt contents" });
    }

    const sanitizedConfig: Record<string, unknown> = {};
    if (systemInstruction !== undefined) {
      if (typeof systemInstruction !== "string" || systemInstruction.length > MAX_SYSTEM_INSTRUCTION_LENGTH) {
        return res.status(400).json({ error: "Invalid system instruction" });
      }
      sanitizedConfig.systemInstruction = systemInstruction;
    }

    if (config !== undefined) {
      if (typeof config !== "object" || config === null || Array.isArray(config)) {
        return res.status(400).json({ error: "Invalid config object" });
      }
      if (config.responseMimeType !== undefined) {
        if (typeof config.responseMimeType !== "string" || !ALLOWED_MIME_TYPES.has(config.responseMimeType)) {
          return res.status(400).json({ error: "Unsupported responseMimeType" });
        }
        sanitizedConfig.responseMimeType = config.responseMimeType;
      }
      if (config.tools !== undefined) {
        if (
          !Array.isArray(config.tools) ||
          config.tools.length > 1 ||
          !config.tools.every(
            (tool: unknown) =>
              tool &&
              typeof tool === "object" &&
              !Array.isArray(tool) &&
              Object.keys(tool).length === 1 &&
              "googleSearch" in tool
          )
        ) {
          return res.status(400).json({ error: "Unsupported tools configuration" });
        }
        sanitizedConfig.tools = [{ googleSearch: {} }];
      }
    }

    const keys = [process.env.GEMINI_API_KEY, process.env.VITE_GEMINI_API_KEY, process.env.API_KEY];
    const apiKey = keys.find((k) => k && k !== "MY_GEMINI_API_KEY" && k !== "your_gemini_api_key_here");

    if (!apiKey) {
      return res.status(503).json({ error: "Service temporarily unavailable" });
    }

    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: resolvedModel,
      contents,
      config: sanitizedConfig,
    });

    res.status(200).json({
      text: response.text ?? "",
      candidates: response.candidates ?? [],
    });
  } catch (error: any) {
    console.error("Error generating content:", error);
    res.status(500).json({ error: "Failed to generate content" });
  }
}
