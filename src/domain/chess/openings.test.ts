import { describe, it, expect } from 'vitest';
import { detectOpening } from './openings';

describe('opening detection', () => {
  it('returns null for an empty game', () => {
    expect(detectOpening('', [])).toBeNull();
  });

  it('detects the Sicilian Defence', () => {
    expect(detectOpening('', ['e4', 'c5'])?.name).toContain('siciliana');
  });

  it('prefers the most specific (longest) match', () => {
    const ruy = detectOpening('', ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']);
    expect(ruy?.eco).toBe('C60');
    const berlin = detectOpening('', ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6']);
    expect(berlin?.eco).toBe('C65');
  });

  it('detects a queen-pawn opening', () => {
    expect(detectOpening('', ['d4', 'd5', 'c4'])?.name).toContain('Gambito de dama');
  });
});
