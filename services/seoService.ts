import seoLocales from '../data/seoLocales.json';

export type SeoLanguage = 'en' | 'fr' | 'ja' | 'ar' | 'hi' | 'es' | 'zh';

export interface SeoLocaleEntry {
  code: SeoLanguage;
  hreflang: string;
  dir: 'ltr' | 'rtl';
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

const SEO_LOCALES = seoLocales as Record<SeoLanguage, SeoLocaleEntry>;
export const SEO_LANGUAGE_CODES: SeoLanguage[] = ['en', 'fr', 'ja', 'ar', 'hi', 'es', 'zh'];

export function getSeoLocale(lang: SeoLanguage): SeoLocaleEntry {
  return SEO_LOCALES[lang] || SEO_LOCALES.en;
}

export function getLanguageUrl(origin: string, pathname: string, lang: SeoLanguage): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const cleanPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const normalizedPath = cleanPath === '/index.html' ? '/' : cleanPath;
  return lang === 'en' ? `${cleanOrigin}${normalizedPath}` : `${cleanOrigin}${normalizedPath}?lang=${lang}`;
}

export function buildStructuredData(lang: SeoLanguage, origin: string, pathname: string) {
  const locale = getSeoLocale(lang);
  const canonicalUrl = getLanguageUrl(origin, pathname, lang);
  const imageUrl = `${origin.replace(/\/+$/, '')}/og-image.jpg`;

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        '@id': `${canonicalUrl}#app`,
        name: locale.siteName,
        alternateName: 'US Presidents Timeline: A Yankee Guessing Game',
        url: canonicalUrl,
        description: locale.description,
        applicationCategory: 'EducationalApplication',
        applicationSubCategory: 'History Trivia Game',
        operatingSystem: 'All',
        browserRequirements: 'Requires JavaScript. Installable as a Progressive Web App.',
        inLanguage: SEO_LANGUAGE_CODES.map((code) => SEO_LOCALES[code].hreflang),
        image: imageUrl,
        isAccessibleForFree: true,
        featureList: locale.featureList,
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
        educationalUse: ['Self-assessment', 'Quiz', 'Review'],
        learningResourceType: 'Interactive Game',
        audience: {
          '@type': 'EducationalAudience',
          educationalRole: 'student',
        },
      },
      {
        '@type': 'WebSite',
        '@id': `${origin.replace(/\/+$/, '')}/#website`,
        name: locale.siteName,
        url: getLanguageUrl(origin, '/', 'en'),
        inLanguage: locale.hreflang,
        description: locale.description,
      },
      {
        '@type': 'FAQPage',
        '@id': `${canonicalUrl}#faq`,
        inLanguage: locale.hreflang,
        mainEntity: locale.faq.map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.answer,
          },
        })),
      },
    ],
  };
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(rel: string, href: string, hreflang?: string) {
  const selector = hreflang
    ? `link[rel="${rel}"][hreflang="${hreflang}"]`
    : `link[rel="${rel}"]:not([hreflang])`;
  let el = document.head.querySelector(selector) as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    if (hreflang) {
      el.setAttribute('hreflang', hreflang);
    }
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function applyClientSeo(lang: SeoLanguage) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const locale = getSeoLocale(lang);
  const origin = window.location.origin;
  const pathname = window.location.pathname || '/';
  const canonicalUrl = getLanguageUrl(origin, pathname, lang);
  const imageUrl = `${origin.replace(/\/+$/, '')}/og-image.jpg`;

  document.documentElement.lang = locale.hreflang;
  document.documentElement.dir = locale.dir;
  document.title = locale.title;

  upsertMeta('name', 'description', locale.description);
  upsertMeta('name', 'keywords', locale.keywords);
  upsertMeta('name', 'apple-mobile-web-app-title', locale.siteName);

  // OpenGraph
  upsertMeta('property', 'og:type', 'website');
  upsertMeta('property', 'og:site_name', locale.siteName);
  upsertMeta('property', 'og:title', locale.title);
  upsertMeta('property', 'og:description', locale.description);
  upsertMeta('property', 'og:url', canonicalUrl);
  upsertMeta('property', 'og:locale', locale.ogLocale);
  upsertMeta('property', 'og:image', imageUrl);
  upsertMeta('property', 'og:image:secure_url', imageUrl);
  upsertMeta('property', 'og:image:type', 'image/jpeg');
  upsertMeta('property', 'og:image:width', '1200');
  upsertMeta('property', 'og:image:height', '630');
  upsertMeta('property', 'og:image:alt', locale.imageAlt);

  // Sync og:locale:alternate tags cleanly
  document.head.querySelectorAll('meta[property="og:locale:alternate"]').forEach((node) => node.remove());
  for (const code of SEO_LANGUAGE_CODES) {
    if (code === lang) continue;
    const altMeta = document.createElement('meta');
    altMeta.setAttribute('property', 'og:locale:alternate');
    altMeta.setAttribute('content', SEO_LOCALES[code].ogLocale);
    document.head.appendChild(altMeta);
  }

  // Twitter / X Card
  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', locale.title);
  upsertMeta('name', 'twitter:description', locale.description);
  upsertMeta('name', 'twitter:image', imageUrl);
  upsertMeta('name', 'twitter:image:alt', locale.imageAlt);

  // Canonical & hreflang alternates
  upsertLink('canonical', canonicalUrl);
  for (const code of SEO_LANGUAGE_CODES) {
    upsertLink('alternate', getLanguageUrl(origin, pathname, code), SEO_LOCALES[code].hreflang);
  }
  upsertLink('alternate', getLanguageUrl(origin, pathname, 'en'), 'x-default');

  // JSON-LD Structured Data
  let jsonLdEl = document.getElementById('seo-json-ld') as HTMLScriptElement | null;
  if (!jsonLdEl) {
    jsonLdEl = document.createElement('script');
    jsonLdEl.id = 'seo-json-ld';
    jsonLdEl.type = 'application/ld+json';
    document.head.appendChild(jsonLdEl);
  }
  jsonLdEl.textContent = JSON.stringify(buildStructuredData(lang, origin, pathname));
}
