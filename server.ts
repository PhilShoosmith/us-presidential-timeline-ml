import fs from "fs";
import http from "http";
import express from "express";
import path from "path";
import { GoogleGenAI } from "@google/genai";

interface SeoLocaleEntry {
  code: string;
  hreflang: string;
  dir: "ltr" | "rtl";
  ogLocale: string;
  nativeName: string;
  siteName: string;
  title: string;
  description: string;
  keywords: string;
  imageAlt: string;
  loadingLabel: string;
  featureList: string[];
  faq: Array<{ question: string; answer: string }>;
  noscriptSummary: string;
}

const SEO_LOCALES = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "data", "seoLocales.json"), "utf8")
) as Record<string, SeoLocaleEntry>;

const VALID_SEO_LANGS = ["en", "fr", "ja", "ar", "hi", "es", "zh"] as const;
type SeoLang = (typeof VALID_SEO_LANGS)[number];

function isValidSeoLang(value: unknown): value is SeoLang {
  return typeof value === "string" && (VALID_SEO_LANGS as readonly string[]).includes(value);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeXml(value: string): string {
  return escapeHtml(value);
}

function resolveRequestOrigin(req: express.Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.origin;
      }
    } catch {
      // Fall through to request headers
    }
  }
  const forwardedProto = req.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const proto = forwardedProto === "https" || forwardedProto === "http" ? forwardedProto : req.protocol === "https" ? "https" : "http";
  const rawHost = req.get("x-forwarded-host")?.split(",")[0]?.trim() || req.get("host") || "localhost:3000";
  const safeHost = /^[a-zA-Z0-9.:[\]-]+$/.test(rawHost) ? rawHost : "localhost:3000";
  return `${proto}://${safeHost}`;
}

function resolveLangFromRequest(req: express.Request): SeoLang {
  const queryLang = typeof req.query.lang === "string" ? req.query.lang.trim().toLowerCase() : "";
  if (isValidSeoLang(queryLang)) {
    return queryLang;
  }
  return "en";
}

function getLocalizedUrl(origin: string, lang: SeoLang): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  return lang === "en" ? `${cleanOrigin}/` : `${cleanOrigin}/?lang=${lang}`;
}

function buildSeoHeadHtml(lang: SeoLang, origin: string): string {
  const locale = SEO_LOCALES[lang] || SEO_LOCALES.en;
  const canonicalUrl = getLocalizedUrl(origin, lang);
  const imageUrl = `${origin.replace(/\/+$/, "")}/og-image.jpg`;

  const altLocaleTags = VALID_SEO_LANGS.filter((code) => code !== lang)
    .map((code) => `    <meta property="og:locale:alternate" content="${escapeHtml(SEO_LOCALES[code].ogLocale)}" />`)
    .join("\n");

  const hreflangTags = VALID_SEO_LANGS.map((code) => {
    const entry = SEO_LOCALES[code];
    return `    <link rel="alternate" hreflang="${escapeHtml(entry.hreflang)}" href="${escapeHtml(getLocalizedUrl(origin, code))}" />`;
  }).join("\n");

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        "@id": `${canonicalUrl}#app`,
        name: locale.siteName,
        alternateName: "US Presidents Timeline: A Yankee Guessing Game",
        url: canonicalUrl,
        description: locale.description,
        applicationCategory: "EducationalApplication",
        applicationSubCategory: "History Trivia Game",
        operatingSystem: "All",
        browserRequirements: "Requires JavaScript. Installable as a Progressive Web App.",
        inLanguage: VALID_SEO_LANGS.map((code) => SEO_LOCALES[code].hreflang),
        image: imageUrl,
        isAccessibleForFree: true,
        featureList: locale.featureList,
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "USD",
        },
        educationalUse: ["Self-assessment", "Quiz", "Review"],
        learningResourceType: "Interactive Game",
        audience: {
          "@type": "EducationalAudience",
          educationalRole: "student",
        },
      },
      {
        "@type": "WebSite",
        "@id": `${origin.replace(/\/+$/, "")}/#website`,
        name: locale.siteName,
        url: getLocalizedUrl(origin, "en"),
        inLanguage: locale.hreflang,
        description: locale.description,
      },
      {
        "@type": "FAQPage",
        "@id": `${canonicalUrl}#faq`,
        inLanguage: locale.hreflang,
        mainEntity: locale.faq.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: item.answer,
          },
        })),
      },
    ],
  };

  const safeJsonLd = JSON.stringify(jsonLd).replace(/</g, "\\u003c");

  return [
    "<!-- SEO:START -->",
    `    <title>${escapeHtml(locale.title)}</title>`,
    `    <meta name="description" content="${escapeHtml(locale.description)}" />`,
    `    <meta name="keywords" content="${escapeHtml(locale.keywords)}" />`,
    `    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />`,
    `    <meta name="author" content="${escapeHtml(locale.siteName)}" />`,
    `    <meta name="apple-mobile-web-app-title" content="${escapeHtml(locale.siteName)}" />`,
    `    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`,
    hreflangTags,
    `    <link rel="alternate" hreflang="x-default" href="${escapeHtml(getLocalizedUrl(origin, "en"))}" />`,
    `    <meta property="og:type" content="website" />`,
    `    <meta property="og:site_name" content="${escapeHtml(locale.siteName)}" />`,
    `    <meta property="og:title" content="${escapeHtml(locale.title)}" />`,
    `    <meta property="og:description" content="${escapeHtml(locale.description)}" />`,
    `    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`,
    `    <meta property="og:locale" content="${escapeHtml(locale.ogLocale)}" />`,
    altLocaleTags,
    `    <meta property="og:image" content="${escapeHtml(imageUrl)}" />`,
    `    <meta property="og:image:secure_url" content="${escapeHtml(imageUrl)}" />`,
    `    <meta property="og:image:type" content="image/jpeg" />`,
    `    <meta property="og:image:width" content="1200" />`,
    `    <meta property="og:image:height" content="630" />`,
    `    <meta property="og:image:alt" content="${escapeHtml(locale.imageAlt)}" />`,
    `    <meta name="twitter:card" content="summary_large_image" />`,
    `    <meta name="twitter:title" content="${escapeHtml(locale.title)}" />`,
    `    <meta name="twitter:description" content="${escapeHtml(locale.description)}" />`,
    `    <meta name="twitter:image" content="${escapeHtml(imageUrl)}" />`,
    `    <meta name="twitter:image:alt" content="${escapeHtml(locale.imageAlt)}" />`,
    `    <script id="seo-json-ld" type="application/ld+json">${safeJsonLd}</script>`,
    "    <!-- SEO:END -->",
  ].join("\n");
}

function injectSeoIntoHtml(html: string, lang: SeoLang, origin: string): string {
  const locale = SEO_LOCALES[lang] || SEO_LOCALES.en;
  let output = html.replace(
    /<html\s+lang="[^"]*"(?:\s+dir="[^"]*")?>/i,
    `<html lang="${escapeHtml(locale.hreflang)}" dir="${locale.dir}">`
  );
  output = output.replace(/<!-- SEO:START -->[\s\S]*?<!-- SEO:END -->/, () => buildSeoHeadHtml(lang, origin));
  output = output.replace(
    /<!-- NOSCRIPT:START -->[\s\S]*?<!-- NOSCRIPT:END -->/,
    () => `<!-- NOSCRIPT:START -->${escapeHtml(locale.noscriptSummary)}<!-- NOSCRIPT:END -->`
  );
  output = output.replace(
    /<h1 style="([^"]*)">US Presidents Timeline<\/h1>/,
    (_, styleAttr) => `<h1 style="${styleAttr}">${escapeHtml(locale.siteName)}</h1>`
  );
  output = output.replace(
    /<p style="([^"]*)">Loading historical timeline\.\.\.<\/p>/,
    (_, styleAttr) => `<p style="${styleAttr}">${escapeHtml(locale.loadingLabel)}</p>`
  );
  return output;
}

function buildSitemapXml(origin: string): string {
  const today = new Date().toISOString().slice(0, 10);
  const alternates = VALID_SEO_LANGS.map((alt) => {
    const entry = SEO_LOCALES[alt];
    return `    <xhtml:link rel="alternate" hreflang="${escapeXml(entry.hreflang)}" href="${escapeXml(getLocalizedUrl(origin, alt))}" />`;
  }).join("\n");
  const xDefault = `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(getLocalizedUrl(origin, "en"))}" />`;

  const urls = VALID_SEO_LANGS.map((lang) => {
    const loc = escapeXml(getLocalizedUrl(origin, lang));
    const priority = lang === "en" ? "1.0" : "0.9";
    return [
      "  <url>",
      `    <loc>${loc}</loc>`,
      `    <lastmod>${today}</lastmod>`,
      "    <changefreq>weekly</changefreq>",
      `    <priority>${priority}</priority>`,
      alternates,
      xDefault,
      "  </url>",
    ].join("\n");
  }).join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    urls,
    "</urlset>",
  ].join("\n");
}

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
  const httpServer = http.createServer(app);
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

  // Dynamic SEO endpoints (robots.txt & multilingual hreflang sitemap.xml)
  app.get("/robots.txt", (req, res) => {
    const origin = resolveRequestOrigin(req);
    res
      .type("text/plain")
      .send(`User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`);
  });

  app.get("/sitemap.xml", (req, res) => {
    const origin = resolveRequestOrigin(req);
    res.type("application/xml").send(buildSitemapXml(origin));
  });

  if (process.env.NODE_ENV !== "production") {
    const viteModule = await import("vite");
    const vite = await viteModule.createServer({
      server: {
        middlewareMode: true,
        hmr: { server: httpServer },
      },
      appType: "spa",
    });

    // Inject localized SEO metadata for root HTML requests in dev mode
    app.use(async (req, res, next) => {
      if (req.method !== "GET" || (req.path !== "/" && req.path !== "/index.html")) {
        return next();
      }
      try {
        const templatePath = path.join(process.cwd(), "index.html");
        const rawTemplate = fs.readFileSync(templatePath, "utf8");
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawTemplate);
        const lang = resolveLangFromRequest(req);
        const origin = resolveRequestOrigin(req);
        res.status(200).set({ "Content-Type": "text/html; charset=utf-8" }).send(injectSeoIntoHtml(transformed, lang, origin));
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    const indexHtmlPath = path.join(distPath, "index.html");
    const indexHtmlTemplate = fs.existsSync(indexHtmlPath) ? fs.readFileSync(indexHtmlPath, "utf8") : "";

    app.use(express.static(distPath, { index: false }));
    app.use((req, res) => {
      const lang = resolveLangFromRequest(req);
      const origin = resolveRequestOrigin(req);
      if (indexHtmlTemplate) {
        res.status(200).set({ "Content-Type": "text/html; charset=utf-8" }).send(injectSeoIntoHtml(indexHtmlTemplate, lang, origin));
      } else {
        res.sendFile(indexHtmlPath);
      }
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
