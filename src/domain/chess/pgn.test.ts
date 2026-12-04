import { describe, expect, it } from 'vitest';
import { exportPgn, parsePgn, PgnError } from './pgn';

const GAME_A = `[Event "Test A"]
[Site "Local"]
[Date "2024.01.01"]
[Round "1"]
[White "Alice"]
[Black "Bob"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 1-0
`;

const GAME_B = `[Event "Test B"]
[White "Carol"]
[Black "Dave"]
[Result "0-1"]

1. d4 d5 2. c4 e6 0-1
`;

describe('parsePgn', () => {
  it('parses a single game mainline', () => {
    const [game] = parsePgn(GAME_A);
    expect(game!.tags.White).toBe('Alice');
    expect(game!.result).toBe('1-0');
    expect(game!.mainline.map((n) => n.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6']);
    expect(game!.mainline[0]!.color).toBe('w');
    expect(game!.mainline[1]!.color).toBe('b');
  });

  it('splits a file with multiple games', () => {
    const games = parsePgn(`${GAME_A}\n${GAME_B}`);
    expect(games).toHaveLength(2);
    expect(games[0]!.tags.Event).toBe('Test A');
    expect(games[1]!.tags.Event).toBe('Test B');
    expect(games[1]!.mainline.map((n) => n.san)).toEqual(['d4', 'd5', 'c4', 'e6']);
  });

  it('attaches comments and NAGs to the right moves', () => {
    const [game] = parsePgn('1. e4! e5?! 2. Nf3 {develops} Nc6 *');
    expect(game!.mainline[0]!.nags).toContain(1); // "!"
    expect(game!.mainline[1]!.nags).toContain(6); // "?!"
    expect(game!.mainline[2]!.comment).toBe('develops');
  });

  it('parses a recursive variation on the correct node', () => {
    const [game] = parsePgn('1. e4 e5 2. Nf3 (2. Bc4 Nf6) 2... Nc6 *');
    const nf3 = game!.mainline[2]!;
    expect(nf3.san).toBe('Nf3');
    expect(nf3.variations).toHaveLength(1);
    expect(nf3.variations[0]!.map((n) => n.san)).toEqual(['Bc4', 'Nf6']);
    // Mainline continues unaffected by the variation.
    expect(game!.mainline[3]!.san).toBe('Nc6');
  });

  it('honours a SetUp/FEN starting position with correct move numbers', () => {
    const pgn = `[SetUp "1"]
[FEN "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 2 3"]

3... Nf6 4. Nc3 *`;
    const [game] = parsePgn(pgn);
    expect(game!.mainline[0]!.san).toBe('Nf6');
    expect(game!.mainline[0]!.color).toBe('b');
    expect(game!.mainline[0]!.moveNumber).toBe(3);
    expect(game!.mainline[1]!.san).toBe('Nc3');
    expect(game!.mainline[1]!.moveNumber).toBe(4);
  });

  it('throws PgnError on an illegal move', () => {
    expect(() => parsePgn('1. e4 zz9 *')).toThrow(PgnError);
  });
});

describe('exportPgn', () => {
  it('round-trips mainline, comments and variations', () => {
    const src = '1. e4 e5 2. Nf3 {main} (2. Bc4 Nf6) 2... Nc6 3. Bb5 a6 1-0';
    const parsed = parsePgn(src)[0]!;
    const text = exportPgn(parsed);
    const reparsed = parsePgn(text)[0]!;
    expect(reparsed.mainline.map((n) => n.san)).toEqual(parsed.mainline.map((n) => n.san));
    expect(reparsed.result).toBe('1-0');
    expect(reparsed.mainline[2]!.comment).toBe('main');
    expect(reparsed.mainline[2]!.variations[0]!.map((n) => n.san)).toEqual(['Bc4', 'Nf6']);
  });

  it('emits the Seven Tag Roster', () => {
    const text = exportPgn(parsePgn(GAME_A)[0]!);
    for (const tag of ['Event', 'Site', 'Date', 'Round', 'White', 'Black', 'Result']) {
      expect(text).toContain(`[${tag} `);
    }
  });
});
