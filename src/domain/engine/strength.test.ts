import { describe, it, expect } from 'vitest';
import { resolveStrength, clampElo, isValidElo, ELO_MIN, ELO_MAX } from './strength';

// Reference native range (Stockfish 16 on the dev machine).
const NMIN = 1320;
const NMAX = 3190;

describe('ELO validation', () => {
  it('clamps out-of-range values', () => {
    expect(clampElo(50)).toBe(ELO_MIN);
    expect(clampElo(9999)).toBe(ELO_MAX);
    expect(clampElo(1873)).toBe(1873);
  });
  it('accepts any integer in range, rejects out of range / non-integers', () => {
    expect(isValidElo(100)).toBe(true);
    expect(isValidElo(3200)).toBe(true);
    expect(isValidElo(1487)).toBe(true);
    expect(isValidElo(99)).toBe(false);
    expect(isValidElo(3201)).toBe(false);
    expect(isValidElo(1200.5)).toBe(false);
  });
});

describe('resolveStrength', () => {
  it('uses native UCI_Elo inside the announced range', () => {
    const plan = resolveStrength(1873, 'balanced', NMIN, NMAX);
    expect(plan.useNativeLimit).toBe(true);
    expect(plan.uciElo).toBe(1873);
    expect(plan.targetElo).toBe(1873);
  });

  it('uses the custom controller below the native floor', () => {
    const plan = resolveStrength(600, 'balanced', NMIN, NMAX);
    expect(plan.useNativeLimit).toBe(false);
    expect(plan.uciElo).toBeNull();
    expect(plan.controller.candidates).toBeGreaterThan(1);
    expect(plan.limits.multipv).toBeGreaterThan(1);
  });

  it('weakens more at lower ELO (higher temperature and allowed loss)', () => {
    const low = resolveStrength(200, 'balanced', NMIN, NMAX);
    const high = resolveStrength(1200, 'balanced', NMIN, NMAX);
    expect(low.controller.temperature).toBeGreaterThan(high.controller.temperature);
    expect(low.controller.maxEpLoss).toBeGreaterThan(high.controller.maxEpLoss);
  });

  it('treats the top of the range as effectively full strength', () => {
    const plan = resolveStrength(3200, 'balanced', NMIN, NMAX);
    expect(plan.uciElo).toBeNull();
    expect(plan.controller.maxEpLoss).toBe(0);
  });

  it('falls back to the custom controller when native range is unknown', () => {
    const plan = resolveStrength(1500, 'balanced', null, null);
    expect(plan.useNativeLimit).toBe(false);
    expect(plan.limits.multipv).toBeGreaterThan(1);
  });

  it('does not round the target to the slider step', () => {
    expect(resolveStrength(1327, 'balanced', NMIN, NMAX).uciElo).toBe(1327);
  });
});
