import { t } from '@/i18n';

export interface EloLevel {
  min: number;
  max: number;
  key: keyof ReturnType<typeof t>['level'];
  tone: string;
}

/** Orientative level bands (app labels, not official titles). */
const BANDS: EloLevel[] = [
  { min: 100, max: 499, key: 'beginner', tone: 'text-fg-muted' },
  { min: 500, max: 799, key: 'basic', tone: 'text-info' },
  { min: 800, max: 1099, key: 'amateur', tone: 'text-info' },
  { min: 1100, max: 1399, key: 'intermediate', tone: 'text-success' },
  { min: 1400, max: 1699, key: 'intermediateAdv', tone: 'text-success' },
  { min: 1700, max: 1999, key: 'advanced', tone: 'text-warning' },
  { min: 2000, max: 2299, key: 'expert', tone: 'text-warning' },
  { min: 2300, max: 2599, key: 'master', tone: 'text-danger' },
  { min: 2600, max: 2899, key: 'strongMaster', tone: 'text-danger' },
  { min: 2900, max: 3200, key: 'elite', tone: 'text-cls-brilliant' },
];

export function levelForElo(elo: number): EloLevel {
  return BANDS.find((b) => elo >= b.min && elo <= b.max) ?? BANDS[0]!;
}

export function levelLabel(elo: number): string {
  const band = levelForElo(elo);
  return t().level[band.key];
}

export { BANDS };
