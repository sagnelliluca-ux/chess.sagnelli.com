import { describe, it, expect } from 'vitest';
import {
  createClock,
  startClock,
  tickClock,
  applyMove,
  pauseClock,
  formatClock,
} from './clock';

describe('chess clock', () => {
  it('creates a timed clock with equal time', () => {
    const c = createClock(300, 3);
    expect(c.whiteMs).toBe(300_000);
    expect(c.blackMs).toBe(300_000);
    expect(c.incrementMs).toBe(3000);
    expect(c.unlimited).toBe(false);
  });

  it('treats base 0 as unlimited', () => {
    const c = createClock(0, 0);
    expect(c.unlimited).toBe(true);
    const ticked = tickClock(startClock(c), 5000);
    expect(ticked.whiteMs).toBe(0);
    expect(ticked.flagged).toBeNull();
  });

  it('counts down the active side only', () => {
    let c = startClock(createClock(60, 0));
    c = tickClock(c, 1000);
    expect(c.whiteMs).toBe(59_000);
    expect(c.blackMs).toBe(60_000);
  });

  it('applies Fischer increment to the mover and switches side', () => {
    let c = startClock(createClock(60, 5));
    c = tickClock(c, 2000); // white used 2s
    c = applyMove(c, 'w'); // white moved: +5s, now black active
    expect(c.whiteMs).toBe(63_000);
    expect(c.active).toBe('b');
  });

  it('flags the side that runs out of time', () => {
    let c = startClock(createClock(1, 0));
    c = tickClock(c, 1500);
    expect(c.whiteMs).toBe(0);
    expect(c.flagged).toBe('w');
    expect(c.running).toBe(false);
  });

  it('does not tick when paused', () => {
    let c = startClock(createClock(60, 0));
    c = pauseClock(c);
    c = tickClock(c, 5000);
    expect(c.whiteMs).toBe(60_000);
  });

  it('formats clock values', () => {
    expect(formatClock(300_000)).toBe('05:00');
    expect(formatClock(65_000)).toBe('01:05');
    expect(formatClock(9_500)).toBe('0:09.5');
    expect(formatClock(3_661_000)).toBe('1:01:01');
    expect(formatClock(-100)).toBe('0:00.0');
  });
});
