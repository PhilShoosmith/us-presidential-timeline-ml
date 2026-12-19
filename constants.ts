import { EraConfig, EraId } from './types';

export const ROUNDS_PER_GAME = 10;
export const YEAR_TOLERANCE = 1; // Default tolerance for All Eras
export const TIMELINE_START_YEAR = 1780;
export const TIMELINE_END_YEAR = 2040;
export const ROUND_DURATION_SECONDS = 30;

export const HISTORICAL_PERIODS = [
  { name: 'Early Republic', start: 1789, end: 1849, color: 'bg-cyan-900/50', textColor: 'text-cyan-300', borderColor: 'border-cyan-700', hoverBorder: 'hover:border-cyan-700', timelineColor: 'bg-cyan-600' },
  { name: 'Civil War & Industrialization', start: 1849, end: 1901, color: 'bg-amber-900/50', textColor: 'text-amber-300', borderColor: 'border-amber-700', hoverBorder: 'hover:border-amber-700', timelineColor: 'bg-amber-600' },
  { name: 'The American Century', start: 1901, end: 1969, color: 'bg-indigo-900/50', textColor: 'text-indigo-300', borderColor: 'border-indigo-700', hoverBorder: 'hover:border-indigo-700', timelineColor: 'bg-indigo-600' },
  { name: 'Modern America', start: 1969, end: 2040, color: 'bg-rose-900/50', textColor: 'text-rose-300', borderColor: 'border-rose-700', hoverBorder: 'hover:border-rose-700', timelineColor: 'bg-rose-600' },
];

export const ERA_CONFIGS: EraConfig[] = [
  {
    id: 'all',
    periodName: null,
    labelKey: 'era.all',
    shortLabelKey: 'era.allShort',
    yearRangeLabel: '1789–2025',
    startYear: 1789,
    endYear: 2040,
    timelineStart: TIMELINE_START_YEAR,
    timelineEnd: TIMELINE_END_YEAR,
    timelineTickStep: 20,
    roundDurationSeconds: ROUND_DURATION_SECONDS,
    yearTolerance: YEAR_TOLERANCE,
    accentColor: 'text-blue-300',
    barColor: 'bg-blue-500',
  },
  {
    id: 'early-republic',
    periodName: 'Early Republic',
    labelKey: 'period.earlyRepublic',
    shortLabelKey: 'era.earlyRepublicShort',
    yearRangeLabel: '1789–1849',
    startYear: 1789,
    endYear: 1849,
    timelineStart: 1785,
    timelineEnd: 1855,
    timelineTickStep: 10,
    roundDurationSeconds: 22,
    yearTolerance: 0,
    accentColor: 'text-cyan-300',
    barColor: 'bg-cyan-500',
  },
  {
    id: 'civil-war',
    periodName: 'Civil War & Industrialization',
    labelKey: 'period.civilWar',
    shortLabelKey: 'era.civilWarShort',
    yearRangeLabel: '1849–1901',
    startYear: 1849,
    endYear: 1901,
    timelineStart: 1845,
    timelineEnd: 1905,
    timelineTickStep: 10,
    roundDurationSeconds: 24,
    yearTolerance: 0,
    accentColor: 'text-amber-300',
    barColor: 'bg-amber-500',
  },
  {
    id: 'american-century',
    periodName: 'The American Century',
    labelKey: 'period.americanCentury',
    shortLabelKey: 'era.americanCenturyShort',
    yearRangeLabel: '1901–1969',
    startYear: 1901,
    endYear: 1969,
    timelineStart: 1900,
    timelineEnd: 1970,
    timelineTickStep: 10,
    roundDurationSeconds: 20,
    yearTolerance: 0,
    accentColor: 'text-indigo-300',
    barColor: 'bg-indigo-500',
  },
  {
    id: 'modern-america',
    periodName: 'Modern America',
    labelKey: 'period.modernAmerica',
    shortLabelKey: 'era.modernAmericaShort',
    yearRangeLabel: '1969–2025',
    startYear: 1969,
    endYear: 2040,
    timelineStart: 1965,
    timelineEnd: 2030,
    timelineTickStep: 10,
    roundDurationSeconds: 18,
    yearTolerance: 0,
    accentColor: 'text-rose-300',
    barColor: 'bg-rose-500',
  },
];

export const getEraConfig = (eraId: EraId): EraConfig => {
  return ERA_CONFIGS.find(e => e.id === eraId) || ERA_CONFIGS[0];
};

export const getPresidentEraId = (termStart: number): Exclude<EraId, 'all'> => {
  if (termStart < 1849) return 'early-republic';
  if (termStart < 1901) return 'civil-war';
  if (termStart < 1969) return 'american-century';
  return 'modern-america';
};