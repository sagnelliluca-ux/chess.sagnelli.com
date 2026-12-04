/**
 * Adaptive, offline selection of the next training exercises. Pure: `now` and
 * the player's weak themes are passed in. Due cards come first; among them,
 * favorites and exercises on the player's weak themes are prioritized, then the
 * oldest due date, then the easier ones (to build momentum). If nothing is due,
 * the soonest-upcoming cards are offered so the user can always train.
 */
import { isDue } from './schedule';
import type { TrainingExercise, TrainingTheme } from '@/types';

export interface SelectOptions {
  now: string;
  /** Themes the player is weak at (from statistics), prioritized. */
  weakThemes?: TrainingTheme[];
  limit?: number;
}

export function selectQueue(
  exercises: TrainingExercise[],
  { now, weakThemes = [], limit = 20 }: SelectOptions,
): TrainingExercise[] {
  const weak = new Set(weakThemes);
  const due = exercises.filter((e) => isDue(e, now));
  const pool = due.length > 0 ? due : exercises;

  const score = (e: TrainingExercise): number => {
    let s = 0;
    if (e.favorite) s += 1000;
    if (weak.has(e.theme)) s += 500;
    return s;
  };

  const sorted = [...pool].sort((a, b) => {
    const sd = score(b) - score(a);
    if (sd !== 0) return sd;
    // Oldest due first (new cards — no dueAt — are treated as most overdue).
    const ad = a.dueAt ?? '';
    const bd = b.dueAt ?? '';
    if (ad !== bd) return ad.localeCompare(bd);
    return a.difficulty - b.difficulty;
  });

  return sorted.slice(0, limit);
}

/** Count of exercises due at `now`. */
export function dueCount(exercises: TrainingExercise[], now: string): number {
  return exercises.filter((e) => isDue(e, now)).length;
}
