import { describe, expect, it } from 'vitest';
import { ChessGame } from '@/domain/chess/ChessGame';
import { captureSeeGain, isSacrifice, moveMaterialBalance } from './see';

describe('captureSeeGain', () => {
  it('wins a truly hanging pawn', () => {
    // White Pe4 can take d5; Black has no recapture.
    const g = new ChessGame('k7/8/8/3p4/4P3/8/8/K7 w - - 0 1');
    expect(captureSeeGain(g, 'd5')).toBe(1);
  });

  it('is zero for an evenly defended pawn (no profit)', () => {
    // White exd5, Black recaptures exd5 — an even trade, no material won.
    const g = new ChessGame('k7/8/4p3/3p4/4P3/8/8/K7 w - - 0 1');
    expect(captureSeeGain(g, 'd5')).toBe(0);
  });

  it('is zero when there is no capture available', () => {
    const g = new ChessGame('k7/8/8/8/4P3/8/8/K7 w - - 0 1');
    expect(captureSeeGain(g, 'd5')).toBe(0);
  });
});

describe('moveMaterialBalance / isSacrifice', () => {
  it('flags giving up a knight for nothing as a sacrifice', () => {
    // White knight on d4 walks into e6 where a pawn (f7/d7) can take it for free.
    const fen = 'k7/3ppp2/8/8/3N4/8/8/K7 w - - 0 1';
    const balance = moveMaterialBalance(fen, 'd4e6');
    expect(balance).toBeLessThanOrEqual(-1.5);
    expect(isSacrifice(fen, 'd4e6')).toBe(true);
  });

  it('does not flag a safe developing move as a sacrifice', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    expect(isSacrifice(fen, 'g1f3')).toBe(false);
    expect(moveMaterialBalance(fen, 'g1f3')).toBe(0);
  });

  it('does not flag an equal capture as a sacrifice', () => {
    // 1...exd5 style even recapture: taking a pawn that is defended.
    const fen = 'k7/8/4p3/3p4/4P3/8/8/K7 w - - 0 1';
    // exd5 captures a pawn (+1) and can be recaptured (-1): net 0, not a sac.
    expect(moveMaterialBalance(fen, 'e4d5')).toBe(0);
    expect(isSacrifice(fen, 'e4d5')).toBe(false);
  });
});
