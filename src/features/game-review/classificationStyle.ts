import { t } from '@/i18n';
import type { MoveClassification } from '@/types';

export interface ClassStyle {
  /** Hex colour for chart dots, list markers and arrows. */
  color: string;
  /** Short glyph shown next to the move. */
  glyph: string;
}

const STYLES: Record<MoveClassification, ClassStyle> = {
  brilliant: { color: '#1ba39c', glyph: '!!' },
  great: { color: '#3b82f6', glyph: '!' },
  best: { color: '#22a06b', glyph: '★' },
  excellent: { color: '#5aa469', glyph: '✓' },
  good: { color: '#8aa24a', glyph: '·' },
  book: { color: '#a07b53', glyph: '📖' },
  inaccuracy: { color: '#e0a200', glyph: '?!' },
  mistake: { color: '#e07a1f', glyph: '?' },
  miss: { color: '#d9534f', glyph: '×' },
  blunder: { color: '#c0392b', glyph: '??' },
};

export function classStyle(c: MoveClassification): ClassStyle {
  return STYLES[c];
}

export function classLabel(c: MoveClassification): string {
  return t().classification[c];
}
