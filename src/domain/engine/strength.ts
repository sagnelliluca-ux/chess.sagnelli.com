import type { SearchLimits } from '@/types';

export const ELO_MIN = 100;
export const ELO_MAX = 3200;
export const ELO_DEFAULT = 1200;

export interface StrengthPlan {
  /** Target ELO clamped to the supported range. */
  targetElo: number;
  /** Native UCI_Elo to set, or null when the custom controller must be used. */
  uciElo: number | null;
  /** Whether the native UCI_LimitStrength path applies. */
  useNativeLimit: boolean;
  /** Search budget for the play engine. */
  limits: SearchLimits;
  /** Custom-controller parameters (used when uciElo is null). */
  controller: {
    /** Softmax temperature over EP loss; higher = weaker/looser. */
    temperature: number;
    /** Maximum acceptable EP loss (0..1) when sampling a candidate. */
    maxEpLoss: number;
    /** Number of candidate moves to request (MultiPV). */
    candidates: number;
  };
}

export function clampElo(elo: number): number {
  if (Number.isNaN(elo)) return ELO_DEFAULT;
  return Math.max(ELO_MIN, Math.min(ELO_MAX, Math.round(elo)));
}

export function isValidElo(elo: number): boolean {
  return Number.isInteger(elo) && elo >= ELO_MIN && elo <= ELO_MAX;
}

/**
 * Resolve how to reach a target ELO given the engine's announced native
 * UCI_Elo range (or null when unknown / in the browser fallback).
 *
 *  - In the native range  → UCI_LimitStrength + UCI_Elo (engine's own weakening).
 *  - Below the native floor→ custom candidate-selection controller.
 *  - Above the native ceil → effectively full strength.
 *
 * Styles do not change the plan here; they reweight candidates at selection
 * time (engine side / mock) without contradicting the engine's evaluation.
 */
export function resolveStrength(
  targetEloRaw: number,
  _style: string,
  uciEloMin: number | null,
  uciEloMax: number | null,
): StrengthPlan {
  const targetElo = clampElo(targetEloRaw);
  const hasNative = uciEloMin !== null && uciEloMax !== null;
  const inNative = hasNative && targetElo >= uciEloMin! && targetElo <= uciEloMax!;

  // Movetime grows with strength so weak bots also move a little faster.
  const movetimeMs = Math.round(120 + ((targetElo - ELO_MIN) / (ELO_MAX - ELO_MIN)) * 700);

  if (inNative) {
    return {
      targetElo,
      uciElo: targetElo,
      useNativeLimit: true,
      limits: { movetimeMs, multipv: 1 },
      controller: { temperature: 0.1, maxEpLoss: 0, candidates: 1 },
    };
  }

  // Custom controller (sub-native, or when no native info / fallback engine).
  const aboveCeiling = hasNative && targetElo > uciEloMax!;
  if (aboveCeiling) {
    return {
      targetElo,
      uciElo: null,
      useNativeLimit: false,
      limits: { movetimeMs: Math.max(movetimeMs, 800), multipv: 1 },
      controller: { temperature: 0.05, maxEpLoss: 0, candidates: 1 },
    };
  }

  // Sub-native (e.g. 100..1319): deliberately weaker, coherent selection.
  // Temperature and allowed loss fall as ELO rises toward the floor.
  const floor = uciEloMin ?? 1320;
  const t = Math.max(0, Math.min(1, (floor - targetElo) / (floor - ELO_MIN)));
  const temperature = 0.15 + t * 1.2; // 0.15 .. 1.35
  const maxEpLoss = 0.02 + t * 0.22; // 0.02 .. 0.24
  const candidates = 6;
  const depth = targetElo < 500 ? 4 : targetElo < 900 ? 6 : 8;

  return {
    targetElo,
    uciElo: null,
    useNativeLimit: false,
    limits: { depth, multipv: candidates, movetimeMs },
    controller: { temperature, maxEpLoss, candidates },
  };
}
