/**
 * A small SM-2-derived spaced-repetition scheduler. Pure and deterministic:
 * `now` is passed in, never read from the clock. Intervals are in days;
 * "again" makes the card due immediately so it can be retried in-session.
 *
 * This is a deliberately simple, documented scheduler — not a reimplementation
 * of any specific commercial algorithm.
 */
import type { SrsCard, SrsGrade } from '@/types';

export const MIN_EASE = 1.3;

export function newCard(): SrsCard {
  return { ease: 2.5, intervalDays: 0, reps: 0, dueAt: null };
}

function addDays(iso: string, days: number): string {
  const d = new Date(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString();
}

export function reviewCard(card: SrsCard, grade: SrsGrade, now: string): SrsCard {
  if (grade === 'again') {
    return {
      ease: Math.max(MIN_EASE, card.ease - 0.2),
      intervalDays: 0,
      reps: 0,
      dueAt: now, // due again right away
    };
  }

  const reps = card.reps + 1;
  let ease = card.ease;
  let interval: number;

  if (grade === 'easy') {
    ease = card.ease + 0.15;
    if (reps === 1) interval = 3;
    else if (reps === 2) interval = 6;
    else interval = Math.round(Math.max(1, card.intervalDays) * ease * 1.3);
  } else {
    // "good"
    if (reps === 1) interval = 1;
    else if (reps === 2) interval = 3;
    else interval = Math.round(Math.max(1, card.intervalDays) * ease);
  }

  return {
    ease,
    intervalDays: interval,
    reps,
    dueAt: addDays(now, interval),
  };
}

/** Is a card due for review at `now`? New cards (no dueAt) are always due. */
export function isDue(card: Pick<SrsCard, 'dueAt'>, now: string): boolean {
  if (!card.dueAt) return true;
  return card.dueAt <= now;
}
