import type { ClassificationCounts, MoveClassification } from '@/types';

export const CLASSIFICATIONS: MoveClassification[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
];

/** A zeroed classification tally. */
export function emptyCounts(): ClassificationCounts {
  return {
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    miss: 0,
    blunder: 0,
  };
}

/** Sum two tallies into a new one. */
export function addCounts(a: ClassificationCounts, b: ClassificationCounts): ClassificationCounts {
  const out = emptyCounts();
  for (const k of CLASSIFICATIONS) out[k] = a[k] + b[k];
  return out;
}
