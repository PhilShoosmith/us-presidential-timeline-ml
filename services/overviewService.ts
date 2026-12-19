import { Language } from '../contexts/LanguageContext';

export interface OverviewSource {
  uri: string;
  title: string;
}

export interface OverviewResult {
  text: string;
  sources: OverviewSource[];
  language: Language;
}

const CACHE_PREFIX = 'overview_v1_';
const memoryCache = new Map<string, OverviewResult>();
const inflightRequests = new Map<string, Promise<OverviewResult>>();

const languageNameMap: Record<Language, string> = {
  en: 'English',
  fr: 'French',
  es: 'Spanish',
  ja: 'Japanese',
  zh: 'Chinese',
  ar: 'Arabic',
  hi: 'Hindi',
};

function getCacheKey(presidentId: number, language: Language): string {
  return `${CACHE_PREFIX}${presidentId}_${language}`;
}

function readFromStorage(cacheKey: string): OverviewResult | null {
  try {
    const raw = localStorage.getItem(cacheKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.text === 'string' && Array.isArray(parsed.sources)) {
      return parsed as OverviewResult;
    }
  } catch {
    // Ignore storage read/parse errors
  }
  return null;
}

function writeToStorage(cacheKey: string, value: OverviewResult): void {
  try {
    localStorage.setItem(cacheKey, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchPresidentOverview(options: {
  presidentId: number;
  presidentName: string;
  language: Language;
  useGoogleSearch?: boolean;
  detailedPrompt?: boolean;
}): Promise<OverviewResult> {
  const { presidentId, presidentName, language, useGoogleSearch = false, detailedPrompt = true } = options;
  const cacheKey = getCacheKey(presidentId, language);

  // 1. Check in-memory cache
  const memHit = memoryCache.get(cacheKey);
  if (memHit) return memHit;

  // 2. Check localStorage cache
  const storageHit = readFromStorage(cacheKey);
  if (storageHit) {
    memoryCache.set(cacheKey, storageHit);
    return storageHit;
  }

  // 3. Deduplicate concurrent requests for the same president + language
  const inflight = inflightRequests.get(cacheKey);
  if (inflight) return inflight;

  const targetLangName = languageNameMap[language] || 'English';
  const langPrompt = language !== 'en' ? ` Write the entire response in ${targetLangName}.` : '';
  const basePrompt = detailedPrompt
    ? `Tell me a brief history about the US President ${presidentName}, written in an engaging and accessible tone. Focus on their rise to power, key events during their presidency, and their legacy. Keep it concise, around 3-4 paragraphs.${langPrompt}`
    : `Tell me a brief history about US President ${presidentName}. Focus on key events and legacy.${langPrompt}`;

  const requestBody: Record<string, unknown> = {
    model: 'gemini-3.1-flash-lite',
    contents: basePrompt,
  };
  if (useGoogleSearch) {
    requestBody.config = { tools: [{ googleSearch: {} }] };
  }

  const requestPromise = (async (): Promise<OverviewResult> => {
    const res = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`HTTP ${res.status}: ${errText.substring(0, 120)}`);
    }

    const rawText = await res.text();
    let response: any;
    try {
      response = JSON.parse(rawText);
    } catch {
      throw new Error(`Failed to parse response (Status: ${res.status})`);
    }

    if (response.error) {
      throw new Error(response.error);
    }

    const text = typeof response.text === 'string' ? response.text.trim() : '';
    if (!text) {
      throw new Error('Empty response received');
    }

    const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
    const rawSources = (Array.isArray(groundingChunks) ? groundingChunks : [])
      .map((chunk: any) => chunk?.web)
      .filter((web: any): web is OverviewSource => {
        if (!web || typeof web.uri !== 'string' || typeof web.title !== 'string') return false;
        try {
          const parsedUrl = new URL(web.uri);
          return parsedUrl.protocol === 'https:' || parsedUrl.protocol === 'http:';
        } catch {
          return false;
        }
      });

    const sources = Array.from(new Map(rawSources.map(item => [item.uri, item])).values());
    const result: OverviewResult = { text, sources, language };

    memoryCache.set(cacheKey, result);
    writeToStorage(cacheKey, result);
    return result;
  })();

  inflightRequests.set(cacheKey, requestPromise);
  try {
    return await requestPromise;
  } finally {
    inflightRequests.delete(cacheKey);
  }
}
