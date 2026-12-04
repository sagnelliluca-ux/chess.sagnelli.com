/**
 * Adapters between the app's `GameRecord` and the pure PGN module. Kept out of
 * `domain/chess/pgn.ts` so that module stays free of app-specific types.
 */
import { exportPgn, parsePgn, type ParsedGame, type PgnNode } from '@/domain/chess/pgn';
import { STARTING_FEN } from '@/domain/chess/types';
import type { GameRecord, MoveRecord, GameResult, Termination, TimeControl } from '@/types';

type SaveInput = Omit<GameRecord, 'id'>;

function isoToPgnDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '????.??.??';
  return d.toISOString().slice(0, 10).replace(/-/g, '.');
}

function pgnDateToIso(date: string | undefined): string {
  if (!date || date.includes('?')) return new Date().toISOString();
  const d = new Date(date.replace(/\./g, '-'));
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

function timeControlTag(tc: TimeControl): string {
  if (tc.baseSeconds <= 0) return '-';
  return `${tc.baseSeconds}+${tc.incrementSeconds}`;
}

function parseTimeControl(tag: string | undefined): TimeControl {
  if (!tag || tag === '-' || tag === '?') {
    return { baseSeconds: 0, incrementSeconds: 0, preset: 'unlimited' };
  }
  const m = tag.match(/^(\d+)(?:\+(\d+))?$/);
  if (m) {
    return {
      baseSeconds: Number.parseInt(m[1]!, 10),
      incrementSeconds: m[2] ? Number.parseInt(m[2], 10) : 0,
      preset: 'custom',
    };
  }
  return { baseSeconds: 0, incrementSeconds: 0, preset: 'unlimited' };
}

/** Build a `ParsedGame` (for export) from a stored record. */
export function recordToParsedGame(r: GameRecord): ParsedGame {
  const mainline: PgnNode[] = r.moves.map((m) => ({
    san: m.san,
    uci: m.uci,
    fenBefore: m.fenBefore,
    fenAfter: m.fenAfter,
    color: m.color === 'white' ? 'w' : 'b',
    moveNumber: Math.floor((m.ply + 1) / 2),
    nags: [],
    comment: null,
    variations: [],
  }));
  const tags: Record<string, string> = {
    Event: 'Chess Sagnelli',
    Site: 'Chess Sagnelli (local)',
    Date: isoToPgnDate(r.createdAt),
    Round: '-',
    White: r.whiteName,
    Black: r.blackName,
    Result: r.result,
    TimeControl: timeControlTag(r.timeControl),
    Termination: r.termination,
  };
  if (r.ecoCode) tags.ECO = r.ecoCode;
  if (r.openingName) tags.Opening = r.openingName;
  if (r.bot) {
    // The bot plays the side the human did not.
    const side = r.humanColor === 'white' ? 'BlackElo' : 'WhiteElo';
    tags[side] = String(r.bot.targetElo);
  }
  return { tags, result: r.result as ParsedGame['result'], startFen: r.startFen, mainline };
}

/** Serialize a stored record to PGN text. */
export function exportRecordPgn(r: GameRecord): string {
  return exportPgn(recordToParsedGame(r));
}

function terminationFor(result: GameResult, mainline: PgnNode[]): Termination {
  const last = mainline[mainline.length - 1];
  if (last && last.san.includes('#')) return 'checkmate';
  if (result === '*') return 'in_progress';
  return 'unknown';
}

/** Convert a parsed game into a `saveGame` input (flattens to the main line). */
export function parsedToSaveInput(g: ParsedGame): SaveInput {
  const moves: MoveRecord[] = g.mainline.map((n, i) => ({
    ply: i + 1,
    san: n.san,
    uci: n.uci,
    fenBefore: n.fenBefore,
    fenAfter: n.fenAfter,
    color: n.color === 'w' ? 'white' : 'black',
    clockMs: null,
    timeSpentMs: null,
  }));
  const createdAt = pgnDateToIso(g.tags.Date);
  return {
    createdAt,
    updatedAt: new Date().toISOString(),
    whiteName: g.tags.White ?? 'Blancas',
    blackName: g.tags.Black ?? 'Negras',
    humanColor: null,
    result: g.result as GameResult,
    termination: terminationFor(g.result as GameResult, g.mainline),
    timeControl: parseTimeControl(g.tags.TimeControl),
    bot: null,
    startFen: g.startFen || STARTING_FEN,
    pgn: exportPgn(g),
    moves,
    ecoCode: g.tags.ECO ?? null,
    openingName: g.tags.Opening ?? null,
    favorite: false,
    reviewed: false,
    accuracyWhite: null,
    accuracyBlack: null,
  };
}

/** Parse PGN text into a list of `saveGame` inputs. Throws on invalid moves. */
export function pgnTextToSaveInputs(text: string): SaveInput[] {
  return parsePgn(text).map(parsedToSaveInput);
}
