/** Core chess domain types used across the board, play and analysis features. */

export type Square = string; // 'a1'..'h8'
export type PieceSymbol = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type PieceColor = 'w' | 'b';

export interface Piece {
  type: PieceSymbol;
  color: PieceColor;
}

/** A square with an optional piece (null = empty). */
export interface BoardSquare {
  square: Square;
  piece: Piece | null;
}

/** A legal move in verbose form (superset of chess.js verbose move). */
export interface VerboseMove {
  from: Square;
  to: Square;
  san: string;
  uci: string;
  piece: PieceSymbol;
  color: PieceColor;
  captured?: PieceSymbol;
  promotion?: PieceSymbol;
  flags: string;
  /** True if this move gives check. */
  check: boolean;
  /** True if this move is checkmate. */
  checkmate: boolean;
}

export type GameOverReason =
  | 'checkmate'
  | 'stalemate'
  | 'threefold'
  | 'fifty_move'
  | 'insufficient'
  | null;

export interface GameStatus {
  isGameOver: boolean;
  reason: GameOverReason;
  /** Winner color when checkmate, else null. */
  winner: PieceColor | null;
  inCheck: boolean;
  turn: PieceColor;
}

export const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
