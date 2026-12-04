import { describe, it, expect } from 'vitest';
import { ChessGame } from './ChessGame';
import { STARTING_FEN } from './types';

describe('ChessGame (rules source of truth)', () => {
  it('starts with 20 legal moves and white to move', () => {
    const g = new ChessGame();
    expect(g.turn()).toBe('w');
    expect(g.legalMoves()).toHaveLength(20);
    expect(g.fen()).toBe(STARTING_FEN);
  });

  it('plays a move via from/to and updates the FEN', () => {
    const g = new ChessGame();
    const m = g.move({ from: 'e2', to: 'e4' });
    expect(m?.san).toBe('e4');
    expect(m?.uci).toBe('e2e4');
    expect(g.turn()).toBe('b');
  });

  it('plays a move via UCI', () => {
    const g = new ChessGame();
    expect(g.moveUci('g1f3')?.san).toBe('Nf3');
  });

  it('rejects an illegal move with null (no throw)', () => {
    const g = new ChessGame();
    expect(g.move({ from: 'e2', to: 'e5' })).toBeNull();
  });

  it('handles kingside castling', () => {
    const g = new ChessGame('rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 1');
    g.move({ from: 'f1', to: 'c4' });
    g.move({ from: 'b8', to: 'c6' });
    const castle = g.move({ from: 'e1', to: 'g1' });
    expect(castle?.san).toBe('O-O');
    expect(g.pieceAt('g1')?.type).toBe('k');
    expect(g.pieceAt('f1')?.type).toBe('r');
  });

  it('handles en passant capture', () => {
    // Set up a position where white can capture en passant on d6.
    const g = new ChessGame('rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3');
    const ep = g.move({ from: 'e5', to: 'd6' });
    expect(ep?.flags).toContain('e');
    expect(ep?.captured).toBe('p');
    expect(g.pieceAt('d5')).toBeNull();
  });

  it('handles promotion to queen', () => {
    const g = new ChessGame('8/P7/8/8/8/8/8/k6K w - - 0 1');
    expect(g.needsPromotion('a7', 'a8')).toBe(true);
    const promo = g.move({ from: 'a7', to: 'a8', promotion: 'q' });
    expect(promo?.promotion).toBe('q');
    expect(g.pieceAt('a8')?.type).toBe('q');
  });

  it('detects check', () => {
    const g = new ChessGame('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3');
    expect(g.status().inCheck).toBe(true);
    expect(g.kingSquare('w')).toBe('e1');
  });

  it('detects checkmate (fool’s mate) and winner', () => {
    const g = new ChessGame();
    g.moveUci('f2f3');
    g.moveUci('e7e5');
    g.moveUci('g2g4');
    const mate = g.moveUci('d8h4');
    expect(mate?.checkmate).toBe(true);
    const st = g.status();
    expect(st.isGameOver).toBe(true);
    expect(st.reason).toBe('checkmate');
    expect(st.winner).toBe('b');
  });

  it('detects stalemate', () => {
    const g = new ChessGame('k7/8/1Q6/8/8/8/8/7K b - - 0 1');
    const st = g.status();
    expect(st.isGameOver).toBe(true);
    expect(st.reason).toBe('stalemate');
    expect(st.winner).toBeNull();
  });

  it('detects insufficient material (K vs K)', () => {
    const g = new ChessGame('8/8/8/4k3/8/8/4K3/8 w - - 0 1');
    expect(g.status().reason).toBe('insufficient');
  });

  it('round-trips through PGN', () => {
    const g = new ChessGame();
    g.moveUci('e2e4');
    g.moveUci('e7e5');
    g.moveUci('g1f3');
    const pgn = g.pgn();
    const g2 = ChessGame.fromPgn(pgn);
    expect(g2.history()).toHaveLength(3);
    expect(g2.history()[2]?.san).toBe('Nf3');
  });

  it('undoes the last move', () => {
    const g = new ChessGame();
    g.moveUci('e2e4');
    const undone = g.undo();
    expect(undone?.san).toBe('e4');
    expect(g.turn()).toBe('w');
    expect(g.history()).toHaveLength(0);
  });

  it('validates FEN', () => {
    expect(ChessGame.isValidFen(STARTING_FEN)).toBe(true);
    expect(ChessGame.isValidFen('not a fen')).toBe(false);
    // A legal endgame position is valid; a board with no kings is not.
    expect(ChessGame.isValidFen('8/8/8/4k3/8/4K3/8/8 w - - 0 1')).toBe(true);
    expect(ChessGame.isValidFen('8/8/8/8/8/8/8/8 w - - 0 1')).toBe(false);
  });
});
