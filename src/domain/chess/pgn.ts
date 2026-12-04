/**
 * PGN import/export. Parsing validates every move through chess.js (the single
 * rules source of truth) and builds a move tree that preserves comments,
 * numeric annotation glyphs (NAGs) and recursive variations. Supports files
 * with multiple games.
 *
 * Pure and dependency-light (only chess.js). No I/O here; the Library handles
 * reading/writing files.
 */
import { ChessGame } from './ChessGame';
import { STARTING_FEN } from './types';

/** A move in the tree. `fenBefore`/`fenAfter` come from chess.js. */
export interface PgnNode {
  san: string;
  uci: string;
  fenBefore: string;
  fenAfter: string;
  color: 'w' | 'b';
  moveNumber: number;
  nags: number[];
  comment: string | null;
  /** Alternative lines branching from `fenBefore` (each a full line). */
  variations: PgnNode[][];
}

export type PgnResult = '1-0' | '0-1' | '1/2-1/2' | '*';

export interface ParsedGame {
  tags: Record<string, string>;
  result: PgnResult;
  startFen: string;
  mainline: PgnNode[];
}

export class PgnError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PgnError';
  }
}

// --- Tokenizer -------------------------------------------------------------

type Token =
  | { type: 'san'; value: string }
  | { type: 'comment'; value: string }
  | { type: 'nag'; value: number }
  | { type: 'result'; value: PgnResult }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'movenum' };

const SUFFIX_NAG: Record<string, number> = {
  '!': 1,
  '?': 2,
  '!!': 3,
  '??': 4,
  '!?': 5,
  '?!': 6,
};

function tokenizeMovetext(s: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const n = s.length;
  while (i < n) {
    const c = s[i]!;
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === '{') {
      const end = s.indexOf('}', i + 1);
      const stop = end === -1 ? n : end;
      tokens.push({ type: 'comment', value: s.slice(i + 1, stop).trim() });
      i = end === -1 ? n : end + 1;
      continue;
    }
    if (c === ';') {
      // Line comment to end of line.
      let end = s.indexOf('\n', i + 1);
      if (end === -1) end = n;
      tokens.push({ type: 'comment', value: s.slice(i + 1, end).trim() });
      i = end;
      continue;
    }
    if (c === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }
    if (c === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }
    if (c === '$') {
      let j = i + 1;
      while (j < n && /[0-9]/.test(s[j]!)) j++;
      tokens.push({ type: 'nag', value: Number.parseInt(s.slice(i + 1, j), 10) || 0 });
      i = j;
      continue;
    }
    // Read a whitespace/paren/brace-delimited token.
    let j = i;
    while (j < n && !/[\s(){};]/.test(s[j]!)) j++;
    const raw = s.slice(i, j);
    i = j;
    if (raw === '1-0' || raw === '0-1' || raw === '1/2-1/2' || raw === '*') {
      tokens.push({ type: 'result', value: raw });
      continue;
    }
    // Strip a trailing suffix annotation (!, ?, !!, ...) into a NAG.
    const suffixMatch = raw.match(/([!?]{1,2})$/);
    let move = raw;
    let suffix: string | null = null;
    if (suffixMatch) {
      suffix = suffixMatch[1]!;
      move = raw.slice(0, raw.length - suffix.length);
    }
    // Pure move-number token like "12." or "12..." (possibly glued to a move).
    const numOnly = move.match(/^\d+\.(\.\.)?$/);
    if (numOnly) {
      tokens.push({ type: 'movenum' });
      if (suffix) tokens.push({ type: 'nag', value: SUFFIX_NAG[suffix] ?? 0 });
      continue;
    }
    // Strip a leading move number glued to the SAN, e.g. "12.e4" or "12...Nf6".
    const glued = move.match(/^\d+\.(\.\.)?(.+)$/);
    if (glued) move = glued[2]!;
    if (move.length === 0) {
      if (suffix) tokens.push({ type: 'nag', value: SUFFIX_NAG[suffix] ?? 0 });
      continue;
    }
    tokens.push({ type: 'san', value: move });
    if (suffix) tokens.push({ type: 'nag', value: SUFFIX_NAG[suffix] ?? 0 });
  }
  return tokens;
}

// --- Parser ----------------------------------------------------------------

function parseMoves(
  tokens: Token[],
  start: number,
  startFen: string,
): { nodes: PgnNode[]; next: number } {
  const game = new ChessGame(startFen);
  const nodes: PgnNode[] = [];
  let i = start;
  while (i < tokens.length) {
    const t = tokens[i]!;
    if (t.type === 'result') {
      i++;
      break;
    }
    if (t.type === 'rparen') break; // caller consumes
    if (t.type === 'lparen') {
      const last = nodes[nodes.length - 1];
      const varStartFen = last ? last.fenBefore : startFen;
      const { nodes: vnodes, next } = parseMoves(tokens, i + 1, varStartFen);
      if (last && vnodes.length > 0) last.variations.push(vnodes);
      i = next;
      if (tokens[i] && tokens[i]!.type === 'rparen') i++;
      continue;
    }
    if (t.type === 'comment') {
      const last = nodes[nodes.length - 1];
      if (last) last.comment = last.comment ? `${last.comment} ${t.value}` : t.value;
      i++;
      continue;
    }
    if (t.type === 'nag') {
      const last = nodes[nodes.length - 1];
      if (last && t.value > 0) last.nags.push(t.value);
      i++;
      continue;
    }
    if (t.type === 'movenum') {
      i++;
      continue;
    }
    // SAN
    const fenBefore = game.fen();
    const moveNumber = Number.parseInt(fenBefore.split(' ')[5] ?? '1', 10) || 1;
    const mv = game.move(t.value);
    if (!mv) {
      throw new PgnError(`Illegal or invalid move in PGN: "${t.value}"`);
    }
    nodes.push({
      san: mv.san,
      uci: mv.uci,
      fenBefore,
      fenAfter: game.fen(),
      color: mv.color,
      moveNumber,
      nags: [],
      comment: null,
      variations: [],
    });
    i++;
  }
  return { nodes, next: i };
}

function splitTagsAndMoves(block: string): { tags: Record<string, string>; movetext: string } {
  const tags: Record<string, string> = {};
  const lines = block.split('\n');
  let idx = 0;
  for (; idx < lines.length; idx++) {
    const line = lines[idx]!.trim();
    if (line.length === 0) continue;
    const m = line.match(/^\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]$/);
    if (m) {
      tags[m[1]!] = m[2]!.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    } else {
      break; // first non-tag line starts the movetext
    }
  }
  return { tags, movetext: lines.slice(idx).join('\n') };
}

/** Split a PGN file into individual game blocks (by the `[Event ` boundary). */
export function splitPgnGames(text: string): string[] {
  const normalized = text.replace(/\r\n?/g, '\n');
  const games: string[] = [];
  const lines = normalized.split('\n');
  let current: string[] = [];
  let sawMovesSinceTag = false;
  for (const line of lines) {
    const isEventTag = /^\[Event\s+"/.test(line.trim());
    if (isEventTag && current.length > 0 && sawMovesSinceTag) {
      games.push(current.join('\n'));
      current = [];
      sawMovesSinceTag = false;
    }
    current.push(line);
    if (!/^\[/.test(line.trim()) && line.trim().length > 0) sawMovesSinceTag = true;
  }
  if (current.join('').trim().length > 0) games.push(current.join('\n'));
  return games.filter((g) => g.trim().length > 0);
}

/** Parse a PGN file possibly containing several games. */
export function parsePgn(text: string): ParsedGame[] {
  return splitPgnGames(text).map((block) => {
    const { tags, movetext } = splitTagsAndMoves(block);
    const startFen = tags.FEN ?? STARTING_FEN;
    const tokens = tokenizeMovetext(movetext);
    const resultTok = tokens.find((t) => t.type === 'result') as
      | { type: 'result'; value: PgnResult }
      | undefined;
    const { nodes } = parseMoves(tokens, 0, startFen);
    const result: PgnResult =
      (tags.Result as PgnResult | undefined) ?? resultTok?.value ?? '*';
    return { tags, result, startFen, mainline: nodes };
  });
}

// --- Export ----------------------------------------------------------------

const STR_ORDER = ['Event', 'Site', 'Date', 'Round', 'White', 'Black', 'Result'];

function serializeLine(nodes: PgnNode[]): string {
  const parts: string[] = [];
  let forceNumber = true;
  for (const node of nodes) {
    if (node.color === 'w') {
      parts.push(`${node.moveNumber}.`);
    } else if (forceNumber) {
      parts.push(`${node.moveNumber}...`);
    }
    parts.push(node.san);
    for (const nag of node.nags) parts.push(`$${nag}`);
    if (node.comment) parts.push(`{${node.comment}}`);
    forceNumber = false;
    for (const variation of node.variations) {
      parts.push(`(${serializeLine(variation)})`);
      // After a variation, the next black move must restate its number.
      forceNumber = true;
    }
    if (node.comment) forceNumber = true;
  }
  return parts.join(' ');
}

/** Serialize a parsed game back to PGN text (round-trips comments/variations). */
export function exportPgn(game: ParsedGame): string {
  const tags = { ...game.tags };
  tags.Result = game.result;
  const header: string[] = [];
  for (const key of STR_ORDER) {
    header.push(`[${key} "${(tags[key] ?? defaultTag(key)).replace(/"/g, '\\"')}"]`);
  }
  if (game.startFen !== STARTING_FEN) {
    header.push(`[SetUp "1"]`);
    header.push(`[FEN "${game.startFen}"]`);
  }
  for (const [key, value] of Object.entries(tags)) {
    if (!STR_ORDER.includes(key) && key !== 'FEN' && key !== 'SetUp') {
      header.push(`[${key} "${value.replace(/"/g, '\\"')}"]`);
    }
  }
  const movetext = `${serializeLine(game.mainline)} ${game.result}`.trim();
  return `${header.join('\n')}\n\n${movetext}\n`;
}

function defaultTag(key: string): string {
  switch (key) {
    case 'Event':
      return 'Chess Sagnelli';
    case 'Site':
      return 'Chess Sagnelli (local)';
    case 'Date':
      return '????.??.??';
    case 'Round':
      return '-';
    case 'White':
      return 'White';
    case 'Black':
      return 'Black';
    case 'Result':
      return '*';
    default:
      return '?';
  }
}
