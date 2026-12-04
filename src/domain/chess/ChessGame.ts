import { Chess } from 'chess.js';
import type { GameStatus, PieceColor, Square, VerboseMove } from './types';
import { STARTING_FEN } from './types';

/**
 * Thin, well-typed wrapper over chess.js. This is the single source of truth
 * for rules, legality, SAN/UCI/FEN and PGN in the whole app. No other module
 * re-implements chess rules.
 */
export class ChessGame {
  private chess: Chess;

  constructor(fen: string = STARTING_FEN) {
    this.chess = new Chess(fen);
  }

  static fromPgn(pgn: string): ChessGame {
    const g = new ChessGame();
    g.chess.loadPgn(pgn);
    return g;
  }

  /** Validate a FEN without mutating anything. */
  static isValidFen(fen: string): boolean {
    try {
      new Chess(fen);
      return true;
    } catch {
      return false;
    }
  }

  clone(): ChessGame {
    return new ChessGame(this.fen());
  }

  loadFen(fen: string): void {
    this.chess.load(fen);
  }

  fen(): string {
    return this.chess.fen();
  }

  pgn(): string {
    return this.chess.pgn();
  }

  turn(): PieceColor {
    return this.chess.turn();
  }

  board() {
    return this.chess.board();
  }

  pieceAt(square: Square) {
    return this.chess.get(square as never) || null;
  }

  /** Legal destination squares from a given square. */
  legalDestinations(from: Square): Square[] {
    const moves = this.chess.moves({ square: from as never, verbose: true }) as Array<{
      to: string;
    }>;
    return moves.map((m) => m.to);
  }

  /** All legal moves in verbose form. */
  legalMoves(): VerboseMove[] {
    const moves = this.chess.moves({ verbose: true }) as Array<RawVerbose>;
    return moves.map((m) => this.toVerbose(m));
  }

  /**
   * Attempt a move. Accepts {from,to,promotion}, a UCI string, or a SAN string.
   * Returns the verbose move on success, or null if illegal.
   */
  move(
    input: { from: Square; to: Square; promotion?: string } | string,
  ): VerboseMove | null {
    try {
      const raw = this.chess.move(input as never) as RawVerbose | null;
      if (!raw) return null;
      return this.toVerbose(raw);
    } catch {
      return null;
    }
  }

  /** Play a move given in UCI long algebraic notation, e.g. "e2e4" or "e7e8q". */
  moveUci(uci: string): VerboseMove | null {
    if (uci.length < 4) return null;
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci.length > 4 ? uci[4] : undefined;
    return this.move({ from, to, promotion });
  }

  undo(): VerboseMove | null {
    const raw = this.chess.undo() as RawVerbose | null;
    return raw ? this.toVerbose(raw) : null;
  }

  history(): VerboseMove[] {
    const raw = this.chess.history({ verbose: true }) as RawVerbose[];
    return raw.map((m) => this.toVerbose(m));
  }

  status(): GameStatus {
    const isCheckmate = this.chess.isCheckmate();
    const turn = this.chess.turn();
    let reason: GameStatus['reason'] = null;
    if (isCheckmate) reason = 'checkmate';
    else if (this.chess.isStalemate()) reason = 'stalemate';
    else if (this.chess.isThreefoldRepetition()) reason = 'threefold';
    else if (this.chess.isInsufficientMaterial()) reason = 'insufficient';
    else if (this.chess.isDraw()) reason = 'fifty_move';
    return {
      isGameOver: this.chess.isGameOver(),
      reason,
      winner: isCheckmate ? (turn === 'w' ? 'b' : 'w') : null,
      inCheck: this.chess.isCheck(),
      turn,
    };
  }

  /** Does a move from->to require choosing a promotion piece? */
  needsPromotion(from: Square, to: Square): boolean {
    const piece = this.pieceAt(from);
    if (!piece || piece.type !== 'p') return false;
    const rank = to[1];
    if (piece.color === 'w' && rank !== '8') return false;
    if (piece.color === 'b' && rank !== '1') return false;
    return this.legalDestinations(from).includes(to);
  }

  /** Square of the king for a color (for check highlight). */
  kingSquare(color: PieceColor): Square | null {
    const board = this.chess.board();
    for (const row of board) {
      for (const sq of row) {
        if (sq && sq.type === 'k' && sq.color === color) return sq.square;
      }
    }
    return null;
  }

  moveNumber(): number {
    return this.chess.moveNumber();
  }

  private toVerbose(m: RawVerbose): VerboseMove {
    const uci = m.from + m.to + (m.promotion ?? '');
    const san = m.san ?? '';
    return {
      from: m.from,
      to: m.to,
      san,
      uci,
      piece: m.piece as VerboseMove['piece'],
      color: m.color as PieceColor,
      captured: m.captured as VerboseMove['captured'],
      promotion: m.promotion as VerboseMove['promotion'],
      flags: m.flags ?? '',
      check: san.includes('+') || san.includes('#'),
      checkmate: san.includes('#'),
    };
  }
}

interface RawVerbose {
  from: string;
  to: string;
  san?: string;
  piece: string;
  color: string;
  captured?: string;
  promotion?: string;
  flags?: string;
}
