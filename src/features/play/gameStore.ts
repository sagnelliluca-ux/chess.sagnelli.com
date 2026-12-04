import { create } from 'zustand';
import { ChessGame } from '@/domain/chess/ChessGame';
import type { PieceColor, PieceSymbol, Square, VerboseMove } from '@/domain/chess/types';
import { STARTING_FEN } from '@/domain/chess/types';
import {
  applyMove,
  createClock,
  formatClock,
  pauseClock,
  startClock,
  tickClock,
  type ClockState,
} from '@/domain/chess/clock';
import { engineService } from '@/services/engineService';
import { useEngineStore } from '@/features/engine/engineStore';
import { resolveStrength } from '@/domain/engine/strength';
import { selectWithStyle } from '@/domain/engine/styleSelect';
import { dataService } from '@/services/dataService';
import { botAsOpponent, updateGlicko2 } from '@/domain/rating/glicko2';
import type {
  BotConfig,
  BotStyle,
  Color,
  GameResult,
  MoveRecord,
  Termination,
  TimeControl,
} from '@/types';
import { detectOpening } from '@/domain/chess/openings';

export type GamePhase = 'setup' | 'playing' | 'finished';
export type GameMode = 'bot' | 'local';

export interface MatchConfig {
  mode: GameMode;
  humanColor: Color | 'random';
  bot: { targetElo: number; style: BotStyle; name: string };
  time: TimeControl;
  /** Optional custom starting position (validated FEN). Defaults to the start. */
  startFen?: string;
}

interface GameState {
  phase: GamePhase;
  mode: GameMode;
  fen: string;
  /** Starting position of the current game (standard start unless custom). */
  startFen: string;
  history: VerboseMove[];
  /** Ply currently being viewed (for history navigation); equals history length when live. */
  viewPly: number;
  orientation: Orientation;
  humanColor: Color | null;
  bot: BotConfig | null;
  time: TimeControl;
  clock: ClockState;
  lastMove: { from: Square; to: Square } | null;
  checkSquare: Square | null;
  result: GameResult;
  termination: Termination;
  thinking: boolean;
  openingName: string | null;
  ecoCode: string | null;
  savedGameId: number | null;
  startedAt: string | null;
  // actions
  configureAndStart: (config: MatchConfig) => Promise<void>;
  playHumanMove: (from: Square, to: Square, promotion?: PieceSymbol) => void;
  resign: () => void;
  agreeDraw: () => void;
  newGame: () => void;
  flip: () => void;
  navigate: (ply: number) => void;
  tick: (elapsedMs: number) => void;
}

type Orientation = 'white' | 'black';

// Non-reactive engine/game handle kept outside React state.
let game = new ChessGame();
let moveStartTs = 0;
let seed = Math.floor(Math.random() * 1e9);

function pickColor(choice: Color | 'random'): Color {
  if (choice === 'random') return Math.random() < 0.5 ? 'white' : 'black';
  return choice;
}

function colorToPiece(c: Color): PieceColor {
  return c === 'white' ? 'w' : 'b';
}

export const useGameStore = create<GameState>((set, get) => ({
  phase: 'setup',
  mode: 'bot',
  fen: STARTING_FEN,
  startFen: STARTING_FEN,
  history: [],
  viewPly: 0,
  orientation: 'white',
  humanColor: 'white',
  bot: null,
  time: { baseSeconds: 300, incrementSeconds: 3, preset: 'blitz' },
  clock: createClock(300, 3),
  lastMove: null,
  checkSquare: null,
  result: '*',
  termination: 'in_progress',
  thinking: false,
  openingName: null,
  ecoCode: null,
  savedGameId: null,
  startedAt: null,

  configureAndStart: async (config) => {
    const startFen = config.startFen ?? STARTING_FEN;
    game = new ChessGame(startFen);
    seed = Math.floor(Math.random() * 1e9);
    const humanColor = config.mode === 'local' ? null : pickColor(config.humanColor);
    const bot: BotConfig | null =
      config.mode === 'bot'
        ? {
            targetElo: config.bot.targetElo,
            estimatedElo: null,
            style: config.bot.style,
            name: config.bot.name,
          }
        : null;
    // The clock runs for whichever side is to move in the starting position.
    const clock = startClock(
      createClock(config.time.baseSeconds, config.time.incrementSeconds),
      game.turn(),
    );
    set({
      phase: 'playing',
      mode: config.mode,
      fen: game.fen(),
      startFen,
      history: [],
      viewPly: 0,
      orientation: humanColor === 'black' ? 'black' : 'white',
      humanColor,
      bot,
      time: config.time,
      clock,
      lastMove: null,
      checkSquare: null,
      result: '*',
      termination: 'in_progress',
      thinking: false,
      openingName: null,
      ecoCode: null,
      savedGameId: null,
      startedAt: new Date().toISOString(),
    });
    moveStartTs = Date.now();
    // If it is the bot's turn in the starting position, let it move first.
    if (config.mode === 'bot' && humanColor && game.turn() !== colorToPiece(humanColor)) {
      void triggerBotMove(get, set);
    }
  },

  playHumanMove: (from, to, promotion) => {
    const state = get();
    if (state.phase !== 'playing' || state.thinking) return;
    if (state.viewPly !== state.history.length) return; // viewing history
    // In bot mode, only allow the human's color to move.
    if (state.mode === 'bot' && state.humanColor) {
      if (game.turn() !== colorToPiece(state.humanColor)) return;
    }
    const move = game.move({ from, to, promotion });
    if (!move) return;
    commitMove(move, get, set);
    // Trigger bot reply if applicable.
    const after = get();
    if (after.phase === 'playing' && after.mode === 'bot') {
      void triggerBotMove(get, set);
    }
  },

  resign: () => {
    const state = get();
    if (state.phase !== 'playing') return;
    // The side to move resigns (or human in bot mode).
    const loser =
      state.mode === 'bot' && state.humanColor
        ? colorToPiece(state.humanColor)
        : game.turn();
    endGame(loser === 'w' ? '0-1' : '1-0', 'resignation', get, set);
  },

  agreeDraw: () => {
    const state = get();
    if (state.phase !== 'playing') return;
    endGame('1/2-1/2', 'agreement', get, set);
  },

  newGame: () => {
    game = new ChessGame();
    set({
      phase: 'setup',
      fen: game.fen(),
      startFen: STARTING_FEN,
      history: [],
      viewPly: 0,
      lastMove: null,
      checkSquare: null,
      result: '*',
      termination: 'in_progress',
      thinking: false,
      openingName: null,
      ecoCode: null,
      savedGameId: null,
    });
  },

  flip: () => set((s) => ({ orientation: s.orientation === 'white' ? 'black' : 'white' })),

  navigate: (ply) => {
    const state = get();
    const clamped = Math.max(0, Math.min(ply, state.history.length));
    // Rebuild a view FEN by replaying to `clamped`.
    const view = new ChessGame();
    for (let i = 0; i < clamped; i++) {
      const m = state.history[i]!;
      view.move({ from: m.from, to: m.to, promotion: m.promotion });
    }
    const last =
      clamped > 0 ? state.history[clamped - 1]! : null;
    set({
      viewPly: clamped,
      fen: view.fen(),
      lastMove: last ? { from: last.from, to: last.to } : null,
      checkSquare: clamped === state.history.length ? state.checkSquare : null,
    });
  },

  tick: (elapsedMs) => {
    const state = get();
    if (state.phase !== 'playing' || state.clock.unlimited) return;
    const clock = tickClock(state.clock, elapsedMs);
    if (clock.flagged) {
      // The side that flagged loses (unless opponent has insufficient material — simplified).
      set({ clock });
      endGame(clock.flagged === 'w' ? '0-1' : '1-0', 'timeout', get, set);
      return;
    }
    set({ clock });
  },
}));

/** Apply a move already played on `game` to the store, update clock + status. */
function commitMove(
  move: VerboseMove,
  get: () => GameState,
  set: (partial: Partial<GameState>) => void,
) {
  const state = get();
  const now = Date.now();
  const spent = now - moveStartTs;
  moveStartTs = now;
  const mover: PieceColor = move.color;
  let clock = applyMove(state.clock, mover);
  const history = [...state.history, move];
  const status = game.status();
  const opening = detectOpening(game.fen(), history.map((m) => m.san));
  set({
    fen: game.fen(),
    history,
    viewPly: history.length,
    lastMove: { from: move.from, to: move.to },
    checkSquare: status.inCheck ? game.kingSquare(status.turn) : null,
    clock,
    openingName: opening?.name ?? state.openingName,
    ecoCode: opening?.eco ?? state.ecoCode,
  });
  // Record time spent on the move for the record (approximation).
  lastSpent.set(history.length, spent);

  if (status.isGameOver) {
    const { result, termination } = resultFromStatus(status.reason, status.winner);
    clock = pauseClock(clock);
    set({ clock });
    endGame(result, termination, get, set);
  }
}

async function triggerBotMove(
  get: () => GameState,
  set: (partial: Partial<GameState>) => void,
) {
  const state = get();
  if (state.phase !== 'playing' || !state.bot) return;
  // Only move when it's the bot's turn.
  if (state.humanColor && game.turn() === colorToPiece(state.humanColor)) return;
  set({ thinking: true });
  const playEngine = useEngineStore.getState().play;
  const info = playEngine.status === 'ready' ? playEngine.info : null;
  const strength = resolveStrength(
    state.bot.targetElo,
    state.bot.style,
    info?.uciEloMin ?? null,
    info?.uciEloMax ?? null,
  );
  try {
    const res = await engineService.play({
      fen: game.fen(),
      limits: strength.limits,
      uciElo: strength.uciElo,
      targetElo: state.bot.targetElo,
      style: state.bot.style,
      controller: strength.controller,
      seed: seed + game.history().length,
    });
    if (get().phase !== 'playing') return;
    // Strength decides the default move; a non-balanced style may nudge among
    // the engine's near-best candidates, bounded by styleEpsilon.
    let chosen = res.bestMove;
    if (strength.styleEpsilon > 0 && res.lines.length >= 2) {
      const styled = selectWithStyle(game.fen(), res.lines, state.bot.style, {
        maxEpLoss: strength.styleEpsilon,
        temperature: strength.controller.temperature,
        seed: seed + game.history().length,
      });
      if (styled) chosen = styled;
    }
    if (chosen) {
      const move = game.moveUci(chosen);
      if (move) {
        set({ thinking: false });
        commitMove(move, get, set);
        return;
      }
    }
    set({ thinking: false });
  } catch {
    set({ thinking: false });
  }
}

function resultFromStatus(
  reason: string | null,
  winner: PieceColor | null,
): { result: GameResult; termination: Termination } {
  switch (reason) {
    case 'checkmate':
      return { result: winner === 'w' ? '1-0' : '0-1', termination: 'checkmate' };
    case 'stalemate':
      return { result: '1/2-1/2', termination: 'stalemate' };
    case 'threefold':
      return { result: '1/2-1/2', termination: 'repetition' };
    case 'insufficient':
      return { result: '1/2-1/2', termination: 'insufficient' };
    case 'fifty_move':
      return { result: '1/2-1/2', termination: 'fifty_move' };
    default:
      return { result: '*', termination: 'in_progress' };
  }
}

const lastSpent = new Map<number, number>();

function endGame(
  result: GameResult,
  termination: Termination,
  get: () => GameState,
  set: (partial: Partial<GameState>) => void,
) {
  const state = get();
  if (state.phase === 'finished') return;
  set({
    phase: 'finished',
    result,
    termination,
    thinking: false,
    clock: pauseClock(state.clock),
  });
  void persistGame(get);
}

/** Auto-save the finished game to the local database. */
async function persistGame(get: () => GameState) {
  const state = get();
  const now = new Date().toISOString();
  const humanName = 'Jugador';
  const botName = state.bot ? state.bot.name : 'Jugador 2';
  const whiteName =
    state.mode === 'local'
      ? 'Blancas'
      : state.humanColor === 'white'
        ? humanName
        : botName;
  const blackName =
    state.mode === 'local'
      ? 'Negras'
      : state.humanColor === 'black'
        ? humanName
        : botName;
  const moves: MoveRecord[] = buildMoveRecords(state.history);
  try {
    const saved = await dataService.saveGame({
      createdAt: state.startedAt ?? now,
      updatedAt: now,
      whiteName,
      blackName,
      humanColor: state.humanColor,
      result: state.result,
      termination: state.termination,
      timeControl: state.time,
      bot: state.bot,
      startFen: state.startFen,
      pgn: game.pgn(),
      moves,
      ecoCode: state.ecoCode,
      openingName: state.openingName,
      favorite: false,
      reviewed: false,
      accuracyWhite: null,
      accuracyBlack: null,
    });
    useGameStore.setState({ savedGameId: saved.id });
    await updateRatingAfterGame(state, saved.id);
  } catch {
    // Persistence failure should not crash the UI; surfaced elsewhere.
  }
}

/**
 * Update the player's internal Glicko-2 rating after a finished game against a
 * bot of a known ELO, and append a rating-history point. Only decisive/draw
 * human games count; local two-player and unfinished games are skipped.
 */
async function updateRatingAfterGame(state: GameState, gameId: number) {
  if (state.mode !== 'bot' || !state.bot || !state.humanColor) return;
  if (state.result === '*') return;
  const score =
    state.result === '1/2-1/2'
      ? 0.5
      : (state.result === '1-0' && state.humanColor === 'white') ||
          (state.result === '0-1' && state.humanColor === 'black')
        ? 1
        : 0;
  try {
    const profile = await dataService.getProfile();
    const next = updateGlicko2(
      {
        rating: profile.rating,
        rd: profile.ratingDeviation,
        volatility: profile.ratingVolatility,
      },
      [{ ...botAsOpponent(state.bot.targetElo), score }],
    );
    await dataService.updateProfile({
      rating: next.rating,
      ratingDeviation: next.rd,
      ratingVolatility: next.volatility,
    });
    await dataService.pushRating({
      at: new Date().toISOString(),
      rating: Math.round(next.rating),
      ratingDeviation: Math.round(next.rd),
    });
  } catch {
    // Rating update is best-effort; never block game persistence.
  }
  void gameId;
}

function buildMoveRecords(history: VerboseMove[]): MoveRecord[] {
  const replay = new ChessGame();
  const records: MoveRecord[] = [];
  history.forEach((m, i) => {
    const fenBefore = replay.fen();
    replay.move({ from: m.from, to: m.to, promotion: m.promotion });
    records.push({
      ply: i + 1,
      san: m.san,
      uci: m.uci,
      fenBefore,
      fenAfter: replay.fen(),
      color: m.color === 'w' ? 'white' : 'black',
      clockMs: null,
      timeSpentMs: lastSpent.get(i + 1) ?? null,
    });
  });
  return records;
}

export { formatClock };
