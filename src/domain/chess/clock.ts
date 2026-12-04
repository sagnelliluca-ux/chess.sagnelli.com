import type { PieceColor } from './types';

/**
 * Pure chess-clock model. Kept free of timers so it is deterministic and
 * unit-testable; the UI drives it by calling `tick` on an interval and
 * `applyMove` when a side completes a move (Fischer increment).
 */
export interface ClockState {
  whiteMs: number;
  blackMs: number;
  incrementMs: number;
  /** Side whose clock is currently counting down. */
  active: PieceColor;
  running: boolean;
  /** Set to the color that ran out of time, else null. */
  flagged: PieceColor | null;
  /** Unlimited games have no clock. */
  unlimited: boolean;
}

export function createClock(baseSeconds: number, incrementSeconds: number): ClockState {
  const unlimited = baseSeconds <= 0;
  return {
    whiteMs: unlimited ? 0 : baseSeconds * 1000,
    blackMs: unlimited ? 0 : baseSeconds * 1000,
    incrementMs: incrementSeconds * 1000,
    active: 'w',
    running: false,
    flagged: null,
    unlimited,
  };
}

export function startClock(state: ClockState, active: PieceColor = 'w'): ClockState {
  if (state.unlimited || state.flagged) return state;
  return { ...state, running: true, active };
}

export function pauseClock(state: ClockState): ClockState {
  return { ...state, running: false };
}

/** Subtract elapsed ms from the active side; flag if it hits zero. */
export function tickClock(state: ClockState, elapsedMs: number): ClockState {
  if (state.unlimited || !state.running || state.flagged) return state;
  const key = state.active === 'w' ? 'whiteMs' : 'blackMs';
  const next = Math.max(0, state[key] - elapsedMs);
  const flagged = next === 0 ? state.active : null;
  return {
    ...state,
    [key]: next,
    flagged,
    running: flagged ? false : state.running,
  };
}

/**
 * A side (`mover`) completed a move: add the increment to that side and switch
 * the active clock to the opponent.
 */
export function applyMove(state: ClockState, mover: PieceColor): ClockState {
  if (state.unlimited || state.flagged) return state;
  const key = mover === 'w' ? 'whiteMs' : 'blackMs';
  return {
    ...state,
    [key]: state[key] + state.incrementMs,
    active: mover === 'w' ? 'b' : 'w',
  };
}

/** Format ms as mm:ss, or m:ss.d under 20s for urgency, h:mm:ss over an hour. */
export function formatClock(ms: number): string {
  if (ms < 0) ms = 0;
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  if (ms < 20_000) {
    const tenths = Math.floor((ms % 1000) / 100);
    return `${minutes}:${pad(seconds)}.${tenths}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

function pad(n: number): string {
  return n.toString().padStart(2, '0');
}
