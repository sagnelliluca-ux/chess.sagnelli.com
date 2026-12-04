import type { PieceColor, PieceSymbol } from '@/domain/chess/types';
import { parseFenBoard } from '@/components/board/geometry';

const START_COUNT: Record<PieceSymbol, number> = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };
const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/**
 * Captured pieces and material balance from a FEN, per color. Returns, for each
 * color, the pieces it has *lost* (so the opponent "owns" them in the UI), and
 * the net point advantage for white.
 */
export function capturedFromFen(fen: string): {
  whiteLost: PieceSymbol[];
  blackLost: PieceSymbol[];
  whiteAdvantage: number;
} {
  const board = parseFenBoard(fen);
  const live: Record<PieceColor, Record<PieceSymbol, number>> = {
    w: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
    b: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
  };
  for (const piece of board.values()) {
    live[piece.color][piece.type] += 1;
  }
  const whiteLost: PieceSymbol[] = [];
  const blackLost: PieceSymbol[] = [];
  let whitePoints = 0;
  let blackPoints = 0;
  (Object.keys(START_COUNT) as PieceSymbol[]).forEach((type) => {
    const wLost = START_COUNT[type] - live.w[type];
    const bLost = START_COUNT[type] - live.b[type];
    for (let i = 0; i < Math.max(0, wLost); i++) whiteLost.push(type);
    for (let i = 0; i < Math.max(0, bLost); i++) blackLost.push(type);
    whitePoints += live.w[type] * VALUE[type];
    blackPoints += live.b[type] * VALUE[type];
  });
  return { whiteLost, blackLost, whiteAdvantage: whitePoints - blackPoints };
}
