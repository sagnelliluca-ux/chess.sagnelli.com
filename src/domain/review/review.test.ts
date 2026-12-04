import { describe, expect, it } from 'vitest';
import { expectedPoints, flipEp, logisticScale } from './expectedPoints';
import { classifyMove, epLoss, type ClassifyInput } from './classify';
import { aggregateAccuracy, moveAccuracy } from './accuracy';

describe('expectedPoints', () => {
  it('maps a drawn eval to 0.5 and is symmetric', () => {
    expect(expectedPoints({ cp: 0, mate: null })).toBeCloseTo(0.5, 9);
    const plus = expectedPoints({ cp: 200, mate: null });
    const minus = expectedPoints({ cp: -200, mate: null });
    expect(plus + minus).toBeCloseTo(1, 6);
    expect(plus).toBeGreaterThan(0.5);
  });

  it('collapses mate scores to 1 or 0', () => {
    expect(expectedPoints({ cp: null, mate: 3 })).toBe(1);
    expect(expectedPoints({ cp: null, mate: -2 })).toBe(0);
  });

  it('prefers WDL when present', () => {
    expect(expectedPoints({ cp: 0, mate: null, wdl: [1000, 0, 0] })).toBe(1);
    expect(expectedPoints({ cp: 0, mate: null, wdl: [200, 600, 200] })).toBeCloseTo(0.5, 9);
  });

  it('uses a steeper slope at higher ratings', () => {
    // Same +100cp edge is worth more EP for a stronger player.
    const low = expectedPoints({ cp: 100, mate: null }, 800);
    const high = expectedPoints({ cp: 100, mate: null }, 2500);
    expect(high).toBeGreaterThan(low);
    expect(logisticScale(2500)).toBeLessThan(logisticScale(800));
  });

  it('flips EP for the other side', () => {
    expect(flipEp(0.7)).toBeCloseTo(0.3, 9);
  });
});

function base(overrides: Partial<ClassifyInput>): ClassifyInput {
  return {
    epBefore: 0.6,
    epAfter: 0.6,
    playedIsBest: true,
    inBook: false,
    isSacrifice: false,
    onlyGoodMove: false,
    opponentErredBefore: false,
    ...overrides,
  };
}

describe('classifyMove', () => {
  it('labels book moves', () => {
    expect(classifyMove(base({ inBook: true }))).toBe('book');
  });

  it('labels the engine best move as best', () => {
    expect(classifyMove(base({ playedIsBest: true, epAfter: 0.6 }))).toBe('best');
  });

  it('labels a near-best non-top move as excellent', () => {
    expect(classifyMove(base({ playedIsBest: false, epBefore: 0.6, epAfter: 0.585 }))).toBe(
      'excellent',
    );
  });

  it('applies the EP-loss thresholds (good/inaccuracy/mistake/blunder)', () => {
    expect(classifyMove(base({ playedIsBest: false, epBefore: 0.6, epAfter: 0.56 }))).toBe('good');
    expect(classifyMove(base({ playedIsBest: false, epBefore: 0.6, epAfter: 0.52 }))).toBe(
      'inaccuracy',
    );
    expect(classifyMove(base({ playedIsBest: false, epBefore: 0.6, epAfter: 0.45 }))).toBe(
      'mistake',
    );
    expect(classifyMove(base({ playedIsBest: false, epBefore: 0.8, epAfter: 0.3 }))).toBe('blunder');
  });

  it('labels a sound sacrifice as brilliant', () => {
    expect(
      classifyMove(
        base({ isSacrifice: true, playedIsBest: true, epBefore: 0.65, epAfter: 0.64 }),
      ),
    ).toBe('brilliant');
  });

  it('does not call a sacrifice brilliant when already winning', () => {
    expect(
      classifyMove(base({ isSacrifice: true, playedIsBest: true, epBefore: 0.95, epAfter: 0.95 })),
    ).toBe('best');
  });

  it('labels the only good move as great', () => {
    expect(classifyMove(base({ playedIsBest: true, onlyGoodMove: true }))).toBe('great');
  });

  it('labels a thrown-away opportunity as miss', () => {
    expect(
      classifyMove(
        base({ playedIsBest: false, opponentErredBefore: true, epBefore: 0.7, epAfter: 0.55 }),
      ),
    ).toBe('miss');
  });

  it('epLoss never goes negative', () => {
    expect(epLoss(0.5, 0.6)).toBe(0);
    expect(epLoss(0.6, 0.5)).toBeCloseTo(0.1, 9);
  });
});

describe('accuracy', () => {
  it('gives ~100 for a perfect move and decreases with loss', () => {
    expect(moveAccuracy(0)).toBeCloseTo(100, 6);
    expect(moveAccuracy(0.1)).toBeGreaterThan(moveAccuracy(0.2));
    expect(moveAccuracy(0.1)).toBeGreaterThan(55);
    expect(moveAccuracy(0.1)).toBeLessThan(75);
  });

  it('aggregates toward 100 for consistently good play', () => {
    const entries = Array.from({ length: 20 }, () => ({ accuracy: 98, weight: 0.1 }));
    expect(aggregateAccuracy(entries)).toBeGreaterThan(95);
  });

  it('a single blunder drags the harmonic component down', () => {
    const good = Array.from({ length: 19 }, () => ({ accuracy: 98, weight: 0.1 }));
    const clean = aggregateAccuracy(good);
    const withBlunder = aggregateAccuracy([...good, { accuracy: 5, weight: 1 }]);
    expect(withBlunder).toBeLessThan(clean);
  });

  it('returns 100 for an empty move list', () => {
    expect(aggregateAccuracy([])).toBe(100);
  });
});
