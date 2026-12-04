/**
 * Game Review orchestrator. Drives the analysis engine over every move of a
 * game and produces classified, EP-scored moves plus per-side accuracy.
 *
 * It only *composes* verified pieces: engine evaluations (never invented),
 * the EP model, the SEE sacrifice check, the opening book, and the pure
 * classifier. Supports progress reporting and cooperative cancellation.
 */
import { ChessGame } from '@/domain/chess/ChessGame';
import { detectOpening } from '@/domain/chess/openings';
import { engineService } from '@/services/engineService';
import { classifyMove, epLoss } from '@/domain/review/classify';
import { expectedPoints, flipEp, type MoveEval } from '@/domain/review/expectedPoints';
import { isSacrifice } from '@/domain/review/see';
import { aggregateAccuracy, moveAccuracy, type AccuracyEntry } from '@/domain/review/accuracy';
import { emptyCounts } from '@/features/statistics/counts';
import type {
  AnalyzedMove,
  Color,
  GameRecord,
  MoveClassification,
  PvLine,
  ReviewResult,
  ReviewProgress,
} from '@/types';

export interface ReviewOptions {
  depth: number;
  multipv: number;
  /** Player rating used by the EP model. */
  rating: number;
}

export interface ReviewControls {
  onProgress?: (p: ReviewProgress) => void;
  /** Checked between plies; when true the review stops and returns partials. */
  shouldCancel?: () => boolean;
}

const BOOK_MAX_PLY = 20;

function lineToEval(line: PvLine | undefined): MoveEval {
  return { cp: line?.scoreCp ?? 0, mate: line?.mateIn ?? null, wdl: line?.wdl ?? null };
}

function negateEval(ev: MoveEval): MoveEval {
  return {
    cp: ev.cp === null ? null : -ev.cp,
    mate: ev.mate === null || ev.mate === undefined ? null : -ev.mate,
    wdl: ev.wdl ? [ev.wdl[2], ev.wdl[1], ev.wdl[0]] : null,
  };
}

function chartFromMover(ev: MoveEval, moverColor: Color): number {
  let v: number;
  if (ev.mate !== null && ev.mate !== undefined) v = ev.mate > 0 ? 10 : -10;
  else v = Math.max(-10, Math.min(10, (ev.cp ?? 0) / 100));
  return moverColor === 'white' ? v : -v;
}

export async function reviewGame(
  game: GameRecord,
  opts: ReviewOptions,
  controls: ReviewControls = {},
): Promise<ReviewResult> {
  const analyzed: AnalyzedMove[] = [];
  const total = game.moves.length;
  const sans: string[] = [];
  let prevLoss = 0; // EP loss of the previous (opponent's) move

  for (let i = 0; i < total; i++) {
    if (controls.shouldCancel?.()) break;
    const m = game.moves[i]!;
    sans.push(m.san);

    // Evaluate the position before the move (MultiPV for best + 2nd best).
    const beforeLines = await engineService.evaluate(m.fenBefore, {
      depth: opts.depth,
      multipv: Math.max(2, opts.multipv),
    });
    const best = beforeLines[0];
    const bestEval = lineToEval(best);
    const epBefore = expectedPoints(bestEval, opts.rating);
    const bestUci = best?.pv[0] ?? null;
    const playedIsBest = bestUci !== null && bestUci === m.uci;
    const secondEp =
      beforeLines.length > 1 ? expectedPoints(lineToEval(beforeLines[1]), opts.rating) : null;

    // Evaluate after the played move (reuse the best line when it was played).
    let epAfter: number;
    let evalAfter: MoveEval;
    if (playedIsBest) {
      epAfter = epBefore;
      evalAfter = bestEval;
    } else {
      const status = new ChessGame(m.fenAfter).status();
      if (status.isGameOver) {
        epAfter = status.reason === 'checkmate' ? 1 : 0.5;
        evalAfter = status.reason === 'checkmate' ? { cp: null, mate: 1 } : { cp: 0, mate: null };
      } else {
        const afterLines = await engineService.evaluate(m.fenAfter, {
          depth: opts.depth,
          multipv: 1,
        });
        const oppEval = lineToEval(afterLines[0]);
        epAfter = flipEp(expectedPoints(oppEval, opts.rating));
        evalAfter = negateEval(oppEval);
      }
    }

    const loss = epLoss(epBefore, epAfter);
    const inBook = m.ply <= BOOK_MAX_PLY && detectOpening(m.fenAfter, sans) !== null;
    const sacrifice = !playedIsBest || loss <= 0.02 ? isSacrifice(m.fenBefore, m.uci) : false;
    const onlyGoodMove = secondEp !== null && epBefore - secondEp > 0.15;
    const opponentErredBefore = i > 0 && prevLoss >= 0.1;

    const classification: MoveClassification = classifyMove({
      epBefore,
      epAfter,
      playedIsBest,
      inBook,
      isSacrifice: sacrifice,
      onlyGoodMove,
      opponentErredBefore,
    });

    const bestSan = bestUci ? sanOf(m.fenBefore, bestUci) : null;
    const chart = chartFromMover(evalAfter, m.color);

    analyzed.push({
      ply: m.ply,
      san: m.san,
      uci: m.uci,
      color: m.color,
      fenBefore: m.fenBefore,
      fenAfter: m.fenAfter,
      classification,
      epBefore,
      epAfter,
      epLoss: loss,
      accuracy: moveAccuracy(loss),
      bestMoveUci: bestUci,
      bestMoveSan: bestSan,
      evalBefore: bestEval,
      evalAfter,
      pv: best?.pv ?? [],
      evalForChart: chart,
    });

    prevLoss = loss;
    controls.onProgress?.({ done: i + 1, total, partial: analyzed.slice() });
  }

  return { moves: analyzed, summary: summarize(analyzed) };
}

function sanOf(fenBefore: string, uci: string): string | null {
  const g = new ChessGame(fenBefore);
  const mv = g.moveUci(uci);
  return mv?.san ?? null;
}

function summarize(moves: AnalyzedMove[]): ReviewResult['summary'] {
  const white = { entries: [] as AccuracyEntry[], counts: emptyCounts() };
  const black = { entries: [] as AccuracyEntry[], counts: emptyCounts() };
  let prevChart = 0;
  for (const m of moves) {
    const side = m.color === 'white' ? white : black;
    side.counts[m.classification] += 1;
    side.entries.push({ accuracy: m.accuracy, weight: Math.abs(m.evalForChart - prevChart) });
    prevChart = m.evalForChart;
  }
  return {
    white: { accuracy: aggregateAccuracy(white.entries), counts: white.counts },
    black: { accuracy: aggregateAccuracy(black.entries), counts: black.counts },
  };
}
