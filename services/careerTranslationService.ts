import { useState, useEffect, useRef } from 'react';
import { PresidentCareerProfile, CareerCategory } from '../types';
import { PresidentTenureHighlight } from '../data/presidentsTenureHighlights';
import { Language } from '../contexts/LanguageContext';

const memoryCache = new Map<string, { career: PresidentCareerProfile; tenure: PresidentTenureHighlight | null }>();

const languageNameMap: Record<Language, string> = {
  en: 'English',
  fr: 'French',
  es: 'Spanish',
  ja: 'Japanese',
  zh: 'Chinese',
  ar: 'Arabic',
  hi: 'Hindi',
};

export const getCategoryLabel = (category: CareerCategory, t: (key: string) => string): string => {
  switch (category) {
    case 'education': return t('career.catEducation');
    case 'early_career': return t('career.catEarlyCareer');
    case 'military': return t('career.catMilitary');
    case 'state_local': return t('career.catStateLocal');
    case 'federal_diplomatic': return t('career.catFederalDiplomatic');
    case 'presidency': return t('career.catPresidency');
    case 'post_presidency': return t('career.catPostPresidency');
    default: return category;
  }
};

export function useCareerTranslation(
  careerProfile: PresidentCareerProfile | null | undefined,
  tenureHighlight: PresidentTenureHighlight | null | undefined,
  language: Language
) {
  const [translatedCareer, setTranslatedCareer] = useState<PresidentCareerProfile | null>(careerProfile || null);
  const [translatedTenure, setTranslatedTenure] = useState<PresidentTenureHighlight | null>(tenureHighlight || null);
  const [isTranslating, setIsTranslating] = useState(false);
  const activeRequestId = useRef<string>('');

  useEffect(() => {
    if (!careerProfile) {
      setTranslatedCareer(null);
      setTranslatedTenure(null);
      setIsTranslating(false);
      return;
    }

    if (language === 'en') {
      setTranslatedCareer(careerProfile);
      setTranslatedTenure(tenureHighlight || null);
      setIsTranslating(false);
      return;
    }

    const presidentId = careerProfile.presidentId;
    const cacheKey = `career_data_${presidentId}_${language}`;

    // 1. Check memory cache
    if (memoryCache.has(cacheKey)) {
      const cached = memoryCache.get(cacheKey)!;
      setTranslatedCareer(cached.career);
      setTranslatedTenure(cached.tenure);
      setIsTranslating(false);
      return;
    }

    // 2. Check localStorage cache
    try {
      const stored = localStorage.getItem(cacheKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        memoryCache.set(cacheKey, parsed);
        setTranslatedCareer(parsed.career);
        setTranslatedTenure(parsed.tenure);
        setIsTranslating(false);
        return;
      }
    } catch {
      // Ignore localStorage errors
    }

    // 3. Fallback to English while translating in background
    setTranslatedCareer(careerProfile);
    setTranslatedTenure(tenureHighlight || null);
    setIsTranslating(true);

    const targetLangName = languageNameMap[language] || 'English';
    const requestId = `${presidentId}_${language}_${Date.now()}`;
    activeRequestId.current = requestId;

    const translateData = async () => {
      try {
        const payloadToTranslate = {
          highestEducation: careerProfile.highestEducation,
          almaMater: careerProfile.almaMater,
          primaryField: careerProfile.primaryField,
          steppingStoneRole: careerProfile.steppingStoneRole,
          nodes: careerProfile.treeNodes.map(n => ({
            id: n.id,
            role: n.role,
            organization: n.organization || '',
            location: n.location || '',
            details: n.details
          })),
          tenure: tenureHighlight ? {
            keyEvents: tenureHighlight.keyEvents,
            ukMonarchs: tenureHighlight.ukMonarchs.map(m => ({ roleOrTitle: m.roleOrTitle, notes: m.notes || '' })),
            ukPrimeMinisters: tenureHighlight.ukPrimeMinisters.map(p => ({ roleOrTitle: p.roleOrTitle, notes: p.notes || '' })),
            frenchRulers: tenureHighlight.frenchRulers.map(f => ({ roleOrTitle: f.roleOrTitle, notes: f.notes || '' }))
          } : null
        };

        const res = await fetch('/api/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: 'gemini-3.1-flash-lite',
            contents: `Translate the human-readable text values in this JSON to ${targetLangName}. Preserve all IDs, numbers, and JSON keys exactly. Return JSON only without backticks:\n${JSON.stringify(payloadToTranslate)}`,
            config: { responseMimeType: 'application/json' }
          })
        });

        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const text = data.text;
        const parsedTranslation = typeof text === 'string' ? JSON.parse(text) : text;

        if (activeRequestId.current !== requestId) return;

        // Merge translated career profile
        const newCareerNodes = careerProfile.treeNodes.map(node => {
          const transNode = parsedTranslation.nodes?.find((tn: any) => tn.id === node.id);
          if (!transNode) return node;
          return {
            ...node,
            role: transNode.role || node.role,
            organization: transNode.organization || node.organization,
            location: transNode.location || node.location,
            details: transNode.details || node.details
          };
        });

        const newCareer: PresidentCareerProfile = {
          ...careerProfile,
          highestEducation: parsedTranslation.highestEducation || careerProfile.highestEducation,
          almaMater: parsedTranslation.almaMater || careerProfile.almaMater,
          primaryField: parsedTranslation.primaryField || careerProfile.primaryField,
          steppingStoneRole: parsedTranslation.steppingStoneRole || careerProfile.steppingStoneRole,
          treeNodes: newCareerNodes
        };

        // Merge translated tenure highlights
        let newTenure: PresidentTenureHighlight | null = tenureHighlight || null;
        if (tenureHighlight && parsedTranslation.tenure) {
          const tTrans = parsedTranslation.tenure;
          newTenure = {
            ...tenureHighlight,
            keyEvents: tTrans.keyEvents && Array.isArray(tTrans.keyEvents) ? tTrans.keyEvents : tenureHighlight.keyEvents,
            ukMonarchs: tenureHighlight.ukMonarchs.map((m, idx) => ({
              ...m,
              roleOrTitle: tTrans.ukMonarchs?.[idx]?.roleOrTitle || m.roleOrTitle,
              notes: tTrans.ukMonarchs?.[idx]?.notes || m.notes
            })),
            ukPrimeMinisters: tenureHighlight.ukPrimeMinisters.map((p, idx) => ({
              ...p,
              roleOrTitle: tTrans.ukPrimeMinisters?.[idx]?.roleOrTitle || p.roleOrTitle,
              notes: tTrans.ukPrimeMinisters?.[idx]?.notes || p.notes
            })),
            frenchRulers: tenureHighlight.frenchRulers.map((f, idx) => ({
              ...f,
              roleOrTitle: tTrans.frenchRulers?.[idx]?.roleOrTitle || f.roleOrTitle,
              notes: tTrans.frenchRulers?.[idx]?.notes || f.notes
            }))
          };
        }

        const toCache = { career: newCareer, tenure: newTenure };
        memoryCache.set(cacheKey, toCache);
        try {
          localStorage.setItem(cacheKey, JSON.stringify(toCache));
        } catch {
          // Ignore quota errors
        }

        setTranslatedCareer(newCareer);
        setTranslatedTenure(newTenure);
      } catch (err) {
        console.warn('Career translation warning:', err);
      } finally {
        if (activeRequestId.current === requestId) {
          setIsTranslating(false);
        }
      }
    };

    translateData();
  }, [careerProfile, tenureHighlight, language]);

  return {
    translatedCareer: translatedCareer || careerProfile || null,
    translatedTenure: translatedTenure || tenureHighlight || null,
    isTranslating
  };
}
