/**
 * Generate training exercises from real mistakes in reviewed games.
 *
 * Only the human player's own errors (blunder / mistake / miss) become
 * exercises, and only when the review stored a best move and the position
 * before the move. The "solution" is the engine's stored PV — nothing is
 * invented. The theme is derived from the best move's real effect on the board
 * (mate / capture / check), using chess.js as the single source of truth.
 */
import { ChessGame } from '@/domain/chess/ChessGame';
import { isSacrifice, moveMaterialBalance } from '@/domain/review/see';
import type {
  ExerciseDraft,
  GameSummary,
  MoveClassification,
  StoredReview,
  TrainingTheme,
} from '@/types';

/** Classifications that are worth drilling. */
const TRAINABLE: ReadonlySet<MoveClassification> = new Set(['blunder', 'mistake', 'miss']);

const ENDGAME_PLY = 40;

export interface GenerateOptions {
  /** Only exercises from the human side are produced; this maps game→color. */
  games: GameSummary[];
}

export function generateExercises(
  reviews: StoredReview[],
  { games }: GenerateOptions,
): ExerciseDraft[] {
  const humanColorByGame = new Map(games.map((g) => [g.id, g.humanColor]));
  const drafts: ExerciseDraft[] = [];
  const seen = new Set<string>();

  for (const review of reviews) {
    const humanColor = humanColorByGame.get(review.gameId) ?? null;
    for (const mv of review.moves) {
      if (!TRAINABLE.has(mv.classification)) continue;
      if (humanColor !== null && mv.color !== humanColor) continue;
      if (!mv.bestMoveUci || !mv.fenBefore) continue;

      // Dedup by position + best move (the same mistake twice is one drill).
      const key = `${mv.fenBefore}|${mv.bestMoveUci}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const theme = deriveTheme(mv.fenBefore, mv.bestMoveUci, mv.pv, mv.ply);
      const difficulty = deriveDifficulty(mv.epLost, mv.ply, review.playerRating);

      drafts.push({
        sourceGameId: review.gameId,
        sourcePly: mv.ply,
        fen: mv.fenBefore,
        sideToMove: sideToMove(mv.fenBefore),
        bestMoveUci: mv.bestMoveUci,
        solution: mv.pv.length ? mv.pv : [mv.bestMoveUci],
        theme,
        difficulty,
      });
    }
  }

  return drafts;
}

function sideToMove(fen: string): 'w' | 'b' {
  return fen.split(' ')[1] === 'b' ? 'b' : 'w';
}

export function deriveTheme(
  fen: string,
  bestUci: string,
  pv: string[],
  ply: number,
): TrainingTheme {
  const g = new ChessGame(fen);
  const mv = g.moveUci(bestUci);
  if (!mv) return ply > ENDGAME_PLY ? 'endgame' : 'positional';

  // Mate: the best move is mate, or the stored PV forces mate within its length.
  if (mv.checkmate) return 'mate';
  if (pvForcesMate(fen, pv)) return 'mate';

  // Tactic: the best move wins material (a winning capture / verified by SEE),
  // i.e. not a losing sacrifice and it changes material in our favour, or the
  // position before was a sacrifice to punish.
  const balance = moveMaterialBalance(fen, bestUci);
  if (balance >= 1 && !isSacrifice(fen, bestUci)) return 'tactic';

  if (mv.check) return 'check';
  if (ply > ENDGAME_PLY) return 'endgame';
  return 'positional';
}

function pvForcesMate(fen: string, pv: string[]): boolean {
  if (pv.length === 0) return false;
  const g = new ChessGame(fen);
  for (const uci of pv) {
    const mv = g.moveUci(uci);
    if (!mv) return false;
    if (mv.checkmate) return true;
  }
  return false;
}

/**
 * Difficulty as an ELO-like integer: the bigger the swing and the later the
 * phase, the harder to find. Clamped to a sane band. Documented heuristic.
 */
export function deriveDifficulty(epLost: number, ply: number, playerRating: number): number {
  const base = 1000 + epLost * 2200 + (ply > ENDGAME_PLY ? 150 : 0);
  // Nudge toward the player's own level so drills feel relevant.
  const blended = base * 0.8 + playerRating * 0.2;
  return Math.max(800, Math.min(2600, Math.round(blended)));
}
