import { describe, expect, it } from 'vitest';
import { selectWithStyle, styleMultiplier } from './styleSelect';
import { cpToEp, lineEp } from './ep';
import type { PvLine } from '@/types';

function line(multipv: number, cp: number, uci: string): PvLine {
  return {
    multipv,
    depth: 12,
    selDepth: null,
    scoreCp: cp,
    mateIn: null,
    wdl: null,
    nodes: null,
    nps: null,
    timeMs: null,
    pv: [uci],
  };
}

// After 1.e4 d5 — white to move; e4d5 is a capture, g1f3/b1c3 develop, d2d4 centers.
const AFTER_E4_D5 = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2';

describe('EP helper', () => {
  it('maps 0 cp to half a point and is monotonic', () => {
    expect(cpToEp(0)).toBeCloseTo(0.5, 9);
    expect(cpToEp(400)).toBeGreaterThan(cpToEp(0));
    expect(cpToEp(-400)).toBeLessThan(cpToEp(0));
  });

  it('collapses mate to 1 or 0', () => {
    expect(lineEp(line(1, 0, 'a1a1') as PvLine)).toBeCloseTo(0.5, 9);
    expect(lineEp({ ...line(1, 0, 'x'), scoreCp: null, mateIn: 2 })).toBe(1);
    expect(lineEp({ ...line(1, 0, 'x'), scoreCp: null, mateIn: -2 })).toBe(0);
  });
});

describe('styleMultiplier', () => {
  it('is always 1 for the balanced style', () => {
    expect(styleMultiplier(AFTER_E4_D5, 'e4d5', 'balanced')).toBe(1);
    expect(styleMultiplier(AFTER_E4_D5, 'g1f3', 'balanced')).toBe(1);
  });

  it('rewards captures for the aggressive style', () => {
    expect(styleMultiplier(AFTER_E4_D5, 'e4d5', 'aggressive')).toBeGreaterThan(
      styleMultiplier(AFTER_E4_D5, 'g1f3', 'aggressive'),
    );
  });

  it('rewards centre and development for the positional style', () => {
    expect(styleMultiplier(AFTER_E4_D5, 'd2d4', 'positional')).toBeGreaterThan(1);
    expect(styleMultiplier(AFTER_E4_D5, 'g1f3', 'positional')).toBeGreaterThan(1);
  });

  it('rewards castling and penalises king wandering for the defensive style', () => {
    const castleFen = 'rnbqk2r/ppppbppp/5n2/4p3/4P3/5N2/PPPPBPPP/RNBQK2R w KQkq - 4 4';
    expect(styleMultiplier(castleFen, 'e1g1', 'defensive')).toBeGreaterThan(1);
    expect(styleMultiplier(castleFen, 'e1f1', 'defensive')).toBeLessThan(1);
  });

  it('returns 1 for an illegal move rather than throwing', () => {
    expect(styleMultiplier(AFTER_E4_D5, 'a1a8', 'aggressive')).toBe(1);
  });
});

describe('selectWithStyle', () => {
  const params = { maxEpLoss: 0.05, temperature: 0.3, seed: 1 };

  it('never picks a move outside the EP-loss budget (safety bound)', () => {
    // A flashy but losing capture must never be chosen.
    const lines = [line(1, 300, 'g1f3'), line(2, -300, 'e4d5')];
    for (let seed = 0; seed < 100; seed++) {
      const mv = selectWithStyle(AFTER_E4_D5, lines, 'aggressive', { ...params, seed });
      expect(mv).toBe('g1f3');
    }
  });

  it('aggressive picks an in-budget capture more often than balanced', () => {
    // Two near-equal candidates (within epsilon); one is a capture.
    const lines = [line(1, 20, 'g1f3'), line(2, 10, 'e4d5')];
    let aggr = 0;
    let bal = 0;
    for (let seed = 0; seed < 300; seed++) {
      if (selectWithStyle(AFTER_E4_D5, lines, 'aggressive', { ...params, seed }) === 'e4d5') aggr++;
      if (selectWithStyle(AFTER_E4_D5, lines, 'balanced', { ...params, seed }) === 'e4d5') bal++;
    }
    expect(aggr).toBeGreaterThan(bal);
  });

  it('is deterministic for a given seed', () => {
    const lines = [line(1, 20, 'g1f3'), line(2, 10, 'e4d5'), line(3, 5, 'b1c3')];
    const a = selectWithStyle(AFTER_E4_D5, lines, 'aggressive', params);
    const b = selectWithStyle(AFTER_E4_D5, lines, 'aggressive', params);
    expect(a).toBe(b);
  });

  it('returns null when there are no candidate lines', () => {
    expect(selectWithStyle(AFTER_E4_D5, [], 'aggressive', params)).toBeNull();
  });
});
