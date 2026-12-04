/**
 * Pure statistics aggregation. Takes the games the player has stored and the
 * persisted reviews, and produces the dashboard bundle. No I/O; fully testable.
 *
 * Everything is computed from the HUMAN player's perspective. Games with no
 * human side (local two-player) are excluded from win/accuracy metrics. Nothing
 * here is invented: accuracy and classifications come only from real reviews,
 * and weaknesses are emitted only when the sample size clears a threshold.
 */
import { CLASSIFICATIONS, emptyCounts } from '@/features/statistics/counts';
import type {
  AccuracyPoint,
  BucketStat,
  ClassificationCounts,
  Color,
  GameResult,
  GameSummary,
  MonthlyStat,
  PhaseStat,
  StatsBundle,
  StoredReview,
  Weakness,
  WinLossDraw,
} from '@/types';

/** Minimum games/moves before a weakness is reported, to avoid noise. */
export const MIN_SAMPLE_GAMES = 5;
export const MIN_SAMPLE_MOVES = 20;

const OPENING_MAX_PLY = 20;
const MIDDLEGAME_MAX_PLY = 40;

function outcomeFor(result: GameResult, color: Color): 'win' | 'loss' | 'draw' | null {
  if (result === '*') return null;
  if (result === '1/2-1/2') return 'draw';
  const whiteWon = result === '1-0';
  const won = (whiteWon && color === 'white') || (!whiteWon && color === 'black');
  return won ? 'win' : 'loss';
}

function emptyWld(): WinLossDraw {
  return { games: 0, wins: 0, losses: 0, draws: 0, winRate: 0 };
}

function addOutcome(w: WinLossDraw, o: 'win' | 'loss' | 'draw'): void {
  w.games += 1;
  if (o === 'win') w.wins += 1;
  else if (o === 'loss') w.losses += 1;
  else w.draws += 1;
}

function finalizeRate(w: WinLossDraw): void {
  w.winRate = w.games ? w.wins / w.games : 0;
}

function botBucket(elo: number | null): { key: string; label: string } {
  if (elo === null) return { key: 'none', label: 'Sin bot' };
  if (elo < 1000) return { key: '0', label: '< 1000' };
  if (elo < 1500) return { key: '1000', label: '1000–1499' };
  if (elo < 2000) return { key: '1500', label: '1500–1999' };
  if (elo < 2500) return { key: '2000', label: '2000–2499' };
  return { key: '2500', label: '≥ 2500' };
}

function phaseOf(ply: number): PhaseStat['phase'] {
  if (ply <= OPENING_MAX_PLY) return 'opening';
  if (ply <= MIDDLEGAME_MAX_PLY) return 'middlegame';
  return 'endgame';
}

export interface StatsInput {
  games: GameSummary[];
  reviews: StoredReview[];
}

export function aggregateStats({ games, reviews }: StatsInput): StatsBundle {
  const totals = { ...emptyWld(), currentStreak: 0, bestStreak: 0 };
  const byColor = { white: emptyWld(), black: emptyWld() };
  const timeMap = new Map<string, BucketStat>();
  const eloMap = new Map<string, BucketStat>();
  const monthMap = new Map<string, MonthlyStat>();
  const openingMap = new Map<string, BucketStat>();
  const accuracyTrend: AccuracyPoint[] = [];

  // Oldest-first for streaks and trend.
  const ordered = [...games].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const humanOutcomes: ('win' | 'loss' | 'draw')[] = [];

  for (const g of ordered) {
    if (g.humanColor === null) continue;
    const o = outcomeFor(g.result, g.humanColor);
    if (o === null) continue; // unfinished

    humanOutcomes.push(o);
    addOutcome(totals, o);
    addOutcome(byColor[g.humanColor], o);

    // Time preset.
    bump(timeMap, g.timePreset, presetLabel(g.timePreset), o);
    // Bot ELO bucket.
    const bb = botBucket(g.botElo);
    bump(eloMap, bb.key, bb.label, o);
    // Opening.
    if (g.openingName) bump(openingMap, g.openingName, g.openingName, o);
    // Monthly.
    const month = g.createdAt.slice(0, 7);
    const m = monthMap.get(month) ?? { month, games: 0, wins: 0, losses: 0, draws: 0 };
    m.games += 1;
    if (o === 'win') m.wins += 1;
    else if (o === 'loss') m.losses += 1;
    else m.draws += 1;
    monthMap.set(month, m);

    // Accuracy trend (from the stored summary accuracy on the human side).
    const acc = g.humanColor === 'white' ? g.accuracyWhite : g.accuracyBlack;
    if (acc !== null && acc !== undefined) {
      accuracyTrend.push({ gameId: g.id, at: g.createdAt, accuracy: acc });
    }
  }

  finalizeRate(totals);
  finalizeRate(byColor.white);
  finalizeRate(byColor.black);
  for (const b of timeMap.values()) b.winRate = b.games ? b.wins / b.games : 0;
  for (const b of eloMap.values()) b.winRate = b.games ? b.wins / b.games : 0;
  for (const b of openingMap.values()) b.winRate = b.games ? b.wins / b.games : 0;

  // Streaks over the ordered human outcomes (win streak).
  totals.currentStreak = trailingWinStreak(humanOutcomes);
  totals.bestStreak = bestWinStreak(humanOutcomes);

  const averageAccuracy = accuracyTrend.length
    ? accuracyTrend.reduce((a, p) => a + p.accuracy, 0) / accuracyTrend.length
    : null;

  // ----- Review-derived metrics (classification, phases) -----
  const gameById = new Map(games.map((g) => [g.id, g]));
  const classification = emptyCounts();
  const phaseAgg = initPhases();
  let reviewedMoves = 0;

  for (const review of reviews) {
    const g = gameById.get(review.gameId);
    const humanColor = g?.humanColor ?? null;
    for (const mv of review.moves) {
      // Only the human's own moves count toward their classification profile.
      if (humanColor !== null && mv.color !== humanColor) continue;
      classification[mv.classification] += 1;
      reviewedMoves += 1;
      const ps = phaseAgg[phaseOf(mv.ply)];
      ps.moves += 1;
      if (mv.classification === 'blunder') ps.blunders += 1;
      else if (mv.classification === 'mistake') ps.mistakes += 1;
      else if (mv.classification === 'inaccuracy') ps.inaccuracies += 1;
      if (mv.accuracy !== null) ps._accSum += mv.accuracy;
      if (mv.accuracy !== null) ps._accN += 1;
    }
  }

  const phases: PhaseStat[] = (['opening', 'middlegame', 'endgame'] as const).map((phase) => {
    const ps = phaseAgg[phase];
    return {
      phase,
      moves: ps.moves,
      blunders: ps.blunders,
      mistakes: ps.mistakes,
      inaccuracies: ps.inaccuracies,
      avgAccuracy: ps._accN ? ps._accSum / ps._accN : null,
      errorRate: ps.moves ? ((ps.blunders + ps.mistakes) / ps.moves) * 100 : 0,
    };
  });

  const weaknesses = deriveWeaknesses({
    totals,
    byColor,
    byBotElo: sortBuckets(eloMap),
    phases,
    classification,
    reviewedMoves,
  });

  return {
    totals,
    byColor,
    byTimePreset: sortBuckets(timeMap),
    byBotElo: sortBuckets(eloMap),
    monthly: [...monthMap.values()].sort((a, b) => a.month.localeCompare(b.month)),
    accuracyTrend,
    averageAccuracy,
    openings: sortBuckets(openingMap).sort((a, b) => b.games - a.games),
    classification,
    phases,
    weaknesses,
    reviewedGames: reviews.length,
    reviewedMoves,
  };
}

function bump(
  map: Map<string, BucketStat>,
  key: string,
  label: string,
  o: 'win' | 'loss' | 'draw',
): void {
  const b = map.get(key) ?? { key, label, games: 0, wins: 0, winRate: 0 };
  b.games += 1;
  if (o === 'win') b.wins += 1;
  map.set(key, b);
}

function sortBuckets(map: Map<string, BucketStat>): BucketStat[] {
  return [...map.values()].sort((a, b) => a.key.localeCompare(b.key, undefined, { numeric: true }));
}

function trailingWinStreak(outcomes: ('win' | 'loss' | 'draw')[]): number {
  let s = 0;
  for (let i = outcomes.length - 1; i >= 0; i--) {
    if (outcomes[i] === 'win') s += 1;
    else break;
  }
  return s;
}

function bestWinStreak(outcomes: ('win' | 'loss' | 'draw')[]): number {
  let best = 0;
  let cur = 0;
  for (const o of outcomes) {
    if (o === 'win') {
      cur += 1;
      best = Math.max(best, cur);
    } else cur = 0;
  }
  return best;
}

interface PhaseAcc {
  moves: number;
  blunders: number;
  mistakes: number;
  inaccuracies: number;
  _accSum: number;
  _accN: number;
}

function initPhases(): Record<PhaseStat['phase'], PhaseAcc> {
  const mk = (): PhaseAcc => ({
    moves: 0,
    blunders: 0,
    mistakes: 0,
    inaccuracies: 0,
    _accSum: 0,
    _accN: 0,
  });
  return { opening: mk(), middlegame: mk(), endgame: mk() };
}

function presetLabel(preset: string): string {
  const labels: Record<string, string> = {
    bullet: 'Bullet',
    blitz: 'Blitz',
    rapid: 'Rapid',
    classical: 'Clásica',
    custom: 'Personalizada',
    unlimited: 'Sin reloj',
  };
  return labels[preset] ?? preset;
}

interface WeaknessInput {
  totals: WinLossDraw;
  byColor: { white: WinLossDraw; black: WinLossDraw };
  byBotElo: BucketStat[];
  phases: PhaseStat[];
  classification: ClassificationCounts;
  reviewedMoves: number;
}

/**
 * Rule-based weakness detection. Each rule only fires when its sample clears a
 * threshold, so a thin dataset yields no (or few) findings rather than noise.
 */
export function deriveWeaknesses(input: WeaknessInput): Weakness[] {
  const out: Weakness[] = [];
  const { byColor, phases, classification, reviewedMoves } = input;

  // Colour imbalance: markedly worse with one colour.
  if (byColor.white.games >= MIN_SAMPLE_GAMES && byColor.black.games >= MIN_SAMPLE_GAMES) {
    const diff = byColor.white.winRate - byColor.black.winRate;
    if (Math.abs(diff) >= 0.2) {
      const weak = diff > 0 ? 'negras' : 'blancas';
      const s = diff > 0 ? byColor.black : byColor.white;
      out.push({
        id: `color-${weak}`,
        title: `Rindes peor con ${weak}`,
        detail: `${pct(s.winRate)} de victorias con ${weak} frente a ${pct(
          (diff > 0 ? byColor.white : byColor.black).winRate,
        )} con el otro color.`,
        sample: s.games,
        severity: Math.abs(diff) >= 0.35 ? 'high' : 'medium',
      });
    }
  }

  // Endgame fragility: high error rate in the endgame.
  const endgame = phases.find((p) => p.phase === 'endgame');
  if (endgame && endgame.moves >= MIN_SAMPLE_MOVES && endgame.errorRate >= 12) {
    out.push({
      id: 'phase-endgame',
      title: 'Errores en el final',
      detail: `${endgame.errorRate.toFixed(1)} errores graves/errores por cada 100 jugadas en el final.`,
      sample: endgame.moves,
      severity: endgame.errorRate >= 20 ? 'high' : 'medium',
    });
  }

  // Opening shakiness.
  const opening = phases.find((p) => p.phase === 'opening');
  if (opening && opening.moves >= MIN_SAMPLE_MOVES && opening.errorRate >= 8) {
    out.push({
      id: 'phase-opening',
      title: 'Imprecisiones en la apertura',
      detail: `${opening.errorRate.toFixed(1)} errores por cada 100 jugadas en la apertura.`,
      sample: opening.moves,
      severity: opening.errorRate >= 15 ? 'high' : 'medium',
    });
  }

  // Blunder rate overall.
  if (reviewedMoves >= MIN_SAMPLE_MOVES) {
    const blunderRate = (classification.blunder / reviewedMoves) * 100;
    if (blunderRate >= 6) {
      out.push({
        id: 'blunders',
        title: 'Errores graves frecuentes',
        detail: `${blunderRate.toFixed(1)} errores graves por cada 100 jugadas analizadas.`,
        sample: reviewedMoves,
        severity: blunderRate >= 12 ? 'high' : 'medium',
      });
    }
  }

  return out;
}

function pct(x: number): string {
  return `${Math.round(x * 100)}%`;
}

export { CLASSIFICATIONS };
