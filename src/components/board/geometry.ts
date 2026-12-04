import type { PieceColor, PieceSymbol, Square } from '@/domain/chess/types';

export type Orientation = 'white' | 'black';

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export const RANKS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;

export function squareToCoords(square: Square): { file: number; rank: number } {
  return { file: square.charCodeAt(0) - 97, rank: Number(square[1]) - 1 };
}

/** Percentage position (0..100) of a square's top-left for a given orientation. */
export function squareToPercent(square: Square, orientation: Orientation): { x: number; y: number } {
  const { file, rank } = squareToCoords(square);
  const col = orientation === 'white' ? file : 7 - file;
  const row = orientation === 'white' ? 7 - rank : rank;
  return { x: col * 12.5, y: row * 12.5 };
}

/** Light/dark color of a square (true = light). */
export function isLightSquare(square: Square): boolean {
  const { file, rank } = squareToCoords(square);
  return (file + rank) % 2 === 1;
}

/** Parse a FEN board field into a square->piece map. */
export function parseFenBoard(fen: string): Map<Square, { type: PieceSymbol; color: PieceColor }> {
  const map = new Map<Square, { type: PieceSymbol; color: PieceColor }>();
  const board = fen.split(' ')[0] ?? '';
  const rows = board.split('/');
  for (let r = 0; r < 8; r++) {
    const row = rows[r] ?? '';
    let file = 0;
    const rank = 8 - r;
    for (const ch of row) {
      if (/\d/.test(ch)) {
        file += Number(ch);
      } else {
        const sq = `${FILES[file]}${rank}` as Square;
        const color: PieceColor = ch === ch.toLowerCase() ? 'b' : 'w';
        map.set(sq, { type: ch.toLowerCase() as PieceSymbol, color });
        file += 1;
      }
    }
  }
  return map;
}

export function allSquares(): Square[] {
  const out: Square[] = [];
  for (const r of RANKS) for (const f of FILES) out.push(`${f}${r}` as Square);
  return out;
}
