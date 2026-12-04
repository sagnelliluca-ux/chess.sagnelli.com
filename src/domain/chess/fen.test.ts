import { describe, expect, it } from 'vitest';
import {
  fenFullmove,
  fenSideToMove,
  normalizeFen,
  validateFenString,
  STARTING_FEN,
} from './fen';

describe('fen helpers', () => {
  it('accepts the starting position', () => {
    expect(validateFenString(STARTING_FEN).ok).toBe(true);
  });

  it('rejects empty and garbage FENs', () => {
    expect(validateFenString('').ok).toBe(false);
    expect(validateFenString('not a fen').ok).toBe(false);
    expect(validateFenString('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR').ok).toBe(false);
  });

  it('accepts a valid mid-game FEN', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 2 3';
    expect(validateFenString(fen).ok).toBe(true);
  });

  it('normalizes whitespace', () => {
    expect(normalizeFen('  8/8/8/8/8/8/8/8   w  -  -  0  1 ')).toBe('8/8/8/8/8/8/8/8 w - - 0 1');
  });

  it('reads side to move and fullmove number', () => {
    expect(fenSideToMove(STARTING_FEN)).toBe('w');
    const black = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 2 3';
    expect(fenSideToMove(black)).toBe('b');
    expect(fenFullmove(black)).toBe(3);
  });
});
