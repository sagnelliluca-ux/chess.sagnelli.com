import { describe, expect, it } from 'vitest';
import {
  botAsOpponent,
  defaultGlicko2,
  updateGlicko2,
  DEFAULT_RATING,
  DEFAULT_RD,
} from './glicko2';

describe('Glicko-2', () => {
  // The canonical worked example from Glickman's "Example of the Glicko-2
  // system": a 1500/200 player (σ=0.06, τ=0.5) plays three games.
  it('matches the reference worked example', () => {
    const state = { rating: 1500, rd: 200, volatility: 0.06 };
    const results = [
      { opponentRating: 1400, opponentRd: 30, score: 1 },
      { opponentRating: 1550, opponentRd: 100, score: 0 },
      { opponentRating: 1700, opponentRd: 300, score: 0 },
    ];
    const next = updateGlicko2(state, results, 0.5);
    // Reference answers: rating ≈ 1464.06, RD ≈ 151.52, σ ≈ 0.05999.
    expect(next.rating).toBeCloseTo(1464.06, 1);
    expect(next.rd).toBeCloseTo(151.52, 1);
    expect(next.volatility).toBeCloseTo(0.05999, 4);
  });

  it('raises RD when a rating period has no games', () => {
    const state = { rating: 1500, rd: 120, volatility: 0.06 };
    const next = updateGlicko2(state, []);
    expect(next.rating).toBe(1500);
    expect(next.rd).toBeGreaterThan(120);
    expect(next.volatility).toBe(0.06);
  });

  it('raises rating after beating a stronger opponent', () => {
    const next = updateGlicko2(defaultGlicko2(), [
      { ...botAsOpponent(1800), score: 1 },
    ]);
    expect(next.rating).toBeGreaterThan(DEFAULT_RATING);
    // A single game should not collapse RD to tiny values.
    expect(next.rd).toBeLessThan(DEFAULT_RD);
    expect(next.rd).toBeGreaterThan(100);
  });

  it('lowers rating after losing to a weaker opponent', () => {
    const next = updateGlicko2(defaultGlicko2(), [
      { ...botAsOpponent(1200), score: 0 },
    ]);
    expect(next.rating).toBeLessThan(DEFAULT_RATING);
  });

  it('is symmetric: a draw vs an equal opponent barely moves the rating', () => {
    const next = updateGlicko2(
      { rating: 1500, rd: 80, volatility: 0.06 },
      [{ ...botAsOpponent(1500), score: 0.5 }],
    );
    expect(Math.abs(next.rating - 1500)).toBeLessThan(5);
  });

  it('keeps RD within sane bounds', () => {
    let state = defaultGlicko2();
    for (let i = 0; i < 50; i++) {
      state = updateGlicko2(state, [{ ...botAsOpponent(1500), score: i % 2 }]);
    }
    expect(state.rd).toBeGreaterThanOrEqual(30);
    expect(state.rd).toBeLessThanOrEqual(DEFAULT_RD);
  });
});
