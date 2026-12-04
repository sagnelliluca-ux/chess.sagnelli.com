import { useRef } from 'react';
import type { PieceColor, PieceSymbol, Square } from '@/domain/chess/types';
import { parseFenBoard } from './geometry';

export interface LayoutPiece {
  id: number;
  square: Square;
  type: PieceSymbol;
  color: PieceColor;
}

/**
 * Assigns a stable id to each piece and carries it across FEN changes so the
 * board can animate a piece sliding from its old square to its new one. A moved
 * piece (same type+color leaving one square and appearing on another) keeps its
 * id; captures/promotions resolve to fresh ids, which simply fade in/out.
 */
export function useBoardLayout(fen: string): LayoutPiece[] {
  const counter = useRef(0);
  const prev = useRef<Map<Square, LayoutPiece>>(new Map());
  const lastFen = useRef<string | null>(null);

  if (fen !== lastFen.current) {
    prev.current = diff(prev.current, parseFenBoard(fen), counter);
    lastFen.current = fen;
  }

  return Array.from(prev.current.values());
}

function diff(
  previous: Map<Square, LayoutPiece>,
  next: Map<Square, { type: PieceSymbol; color: PieceColor }>,
  counter: { current: number },
): Map<Square, LayoutPiece> {
  const result = new Map<Square, LayoutPiece>();
  const usedIds = new Set<number>();
  const unmatched: Square[] = [];

  // Pass 1: identical piece on the same square keeps its id.
  for (const [sq, piece] of next) {
    const old = previous.get(sq);
    if (old && old.type === piece.type && old.color === piece.color) {
      result.set(sq, { ...old, square: sq });
      usedIds.add(old.id);
    } else {
      unmatched.push(sq);
    }
  }

  // Candidate source pieces: previous pieces whose id is not yet reused.
  const sources = Array.from(previous.values()).filter((p) => !usedIds.has(p.id));

  // Pass 2: match each unmatched target to a moved source of same type+color.
  for (const sq of unmatched) {
    const piece = next.get(sq)!;
    const srcIndex = sources.findIndex(
      (s) => !usedIds.has(s.id) && s.type === piece.type && s.color === piece.color,
    );
    if (srcIndex >= 0) {
      const src = sources[srcIndex]!;
      result.set(sq, { id: src.id, square: sq, type: piece.type, color: piece.color });
      usedIds.add(src.id);
    } else {
      result.set(sq, {
        id: ++counter.current,
        square: sq,
        type: piece.type,
        color: piece.color,
      });
    }
  }

  return result;
}
