/**
 * Static Exchange Evaluation on a single square, used to verify material
 * sacrifices for the "Brilliant" classification. Built on chess.js legal moves
 * (so pins and checks are respected), with the standard least-valuable-attacker
 * convention. No hand-rolled rules — the moves come from the single source of
 * truth.
 */
import { ChessGame } from '@/domain/chess/ChessGame';
import type { PieceSymbol, Square } from '@/domain/chess/types';

export const PIECE_VALUE: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 1000,
};

function val(piece: PieceSymbol | undefined): number {
  return piece ? PIECE_VALUE[piece] : 0;
}

/**
 * Material the side to move can win by initiating captures on `target`
 * (>= 0; it will not start a losing exchange). Recursive, least-valuable
 * attacker first.
 */
export function captureSeeGain(game: ChessGame, target: Square): number {
  const caps = game
    .legalMoves()
    .filter((m) => m.to === target && (m.captured || m.flags.includes('e')));
  if (caps.length === 0) return 0;

  caps.sort((a, b) => val(a.piece) - val(b.piece));
  const atk = caps[0]!;
  const victimValue = val(atk.captured ?? 'p'); // en passant victim is a pawn

  const next = game.clone();
  next.move({ from: atk.from, to: atk.to, promotion: atk.promotion });
  const gain = victimValue - captureSeeGain(next, target);
  return Math.max(0, gain);
}

/**
 * Net material the mover invests with `uci` in position `fenBefore`:
 * (value captured by the move) − (value the opponent can win back on the
 * landing square). A result <= -1.5 means a genuine sacrifice of at least a
 * minor piece's worth.
 */
export function moveMaterialBalance(fenBefore: string, uci: string): number {
  const before = new ChessGame(fenBefore);
  const moved = before.moveUci(uci);
  if (!moved) return 0;
  const capturedValue = moved.captured ? val(moved.captured) : moved.flags.includes('e') ? 1 : 0;
  const to = uci.slice(2, 4) as Square;
  const opponentGain = captureSeeGain(before, to);
  return capturedValue - opponentGain;
}

/** True if `uci` sacrifices at least ~1.5 points of material. */
export function isSacrifice(fenBefore: string, uci: string): boolean {
  return moveMaterialBalance(fenBefore, uci) <= -1.5;
}
