/**
 * FEN helpers built on chess.js (the single rules source of truth). Used by the
 * "start from position" and paste-FEN flows.
 */
import { validateFen } from 'chess.js';
import { STARTING_FEN } from './types';

export interface FenValidation {
  ok: boolean;
  /** Human-readable reason when invalid (English, from chess.js). */
  error?: string;
}

/** Validate a FEN string without mutating anything. */
export function validateFenString(fen: string): FenValidation {
  const trimmed = fen.trim();
  if (!trimmed) return { ok: false, error: 'empty FEN' };
  const res = validateFen(trimmed);
  return res.ok ? { ok: true } : { ok: false, error: res.error };
}

/** Collapse whitespace; returns a canonical single-spaced FEN. */
export function normalizeFen(fen: string): string {
  return fen.trim().replace(/\s+/g, ' ');
}

/** Side to move encoded in a FEN ('w' | 'b'), or 'w' if unparseable. */
export function fenSideToMove(fen: string): 'w' | 'b' {
  const field = normalizeFen(fen).split(' ')[1];
  return field === 'b' ? 'b' : 'w';
}

/** Fullmove number from a FEN (defaults to 1). */
export function fenFullmove(fen: string): number {
  const n = Number.parseInt(normalizeFen(fen).split(' ')[5] ?? '1', 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

export { STARTING_FEN };
