/**
 * Browser-mode persistence backed by localStorage. Mirrors the shape of the
 * SQLite-backed Rust commands so the UI behaves identically with or without
 * the desktop shell. Used for web preview, Vitest and Playwright E2E.
 */
import type {
  AppSettings,
  Color,
  ExerciseDraft,
  GameRecord,
  GameSummary,
  ProfileStats,
  RatingHistoryPoint,
  StoredReview,
  StoredReviewMove,
  TrainingExercise,
  UserProfile,
} from '@/types';
import type { RecordAttemptInput, SaveReviewInput } from '../dataService';

const KEY = 'chess-sagnelli-mockdb-v1';

interface DbShape {
  profile: UserProfile;
  settings: AppSettings;
  games: GameRecord[];
  ratingHistory: RatingHistoryPoint[];
  reviews: Record<number, StoredReview>;
  exercises: TrainingExercise[];
  nextGameId: number;
  nextExerciseId: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  locale: 'es',
  boardTheme: 'emerald',
  pieceSet: 'sagnelli',
  showCoordinates: true,
  showLegalMoves: true,
  showLastMove: true,
  animationMs: 180,
  soundEnabled: true,
  autoFlip: false,
  confirmResign: true,
  analysisThreads: 2,
  analysisHashMb: 256,
  playThreads: 1,
  playHashMb: 64,
  reviewDepth: 18,
  reviewMultiPv: 3,
};

function defaultDb(): DbShape {
  const now = new Date().toISOString();
  return {
    profile: {
      id: 1,
      name: 'Jugador',
      avatar: null,
      rating: 1200,
      ratingDeviation: 350,
      ratingVolatility: 0.06,
      estimatedRating: 1200,
      createdAt: now,
    },
    settings: { ...DEFAULT_SETTINGS },
    games: [],
    ratingHistory: [{ at: now, rating: 1200, ratingDeviation: 350 }],
    reviews: {},
    exercises: [],
    nextGameId: 1,
    nextExerciseId: 1,
  };
}

function read(): DbShape {
  if (typeof localStorage === 'undefined') return defaultDb();
  const raw = localStorage.getItem(KEY);
  if (!raw) {
    const db = defaultDb();
    write(db);
    return db;
  }
  try {
    return { ...defaultDb(), ...(JSON.parse(raw) as DbShape) };
  } catch {
    return defaultDb();
  }
}

function write(db: DbShape): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(KEY, JSON.stringify(db));
}

export const mockDb = {
  getProfile(): UserProfile {
    return read().profile;
  },
  updateProfile(patch: Partial<UserProfile>): UserProfile {
    const db = read();
    db.profile = { ...db.profile, ...patch };
    write(db);
    return db.profile;
  },
  getSettings(): AppSettings {
    return read().settings;
  },
  updateSettings(patch: Partial<AppSettings>): AppSettings {
    const db = read();
    db.settings = { ...db.settings, ...patch };
    write(db);
    return db.settings;
  },
  getStats(): ProfileStats {
    const { games } = read();
    const finished = games.filter((g) => g.result !== '*');
    let wins = 0;
    let losses = 0;
    let draws = 0;
    for (const g of finished) {
      if (g.humanColor === null) continue;
      if (g.result === '1/2-1/2') draws++;
      else if (
        (g.result === '1-0' && g.humanColor === 'white') ||
        (g.result === '0-1' && g.humanColor === 'black')
      )
        wins++;
      else losses++;
    }
    const accs = finished
      .map((g) =>
        g.humanColor === 'white' ? summaryAcc(g, 'white') : summaryAcc(g, 'black'),
      )
      .filter((a): a is number => a !== null);
    return {
      gamesPlayed: finished.length,
      wins,
      losses,
      draws,
      currentStreak: streak(finished),
      bestStreak: bestStreak(finished),
      averageAccuracy: accs.length ? accs.reduce((a, b) => a + b, 0) / accs.length : null,
    };
  },
  listGames(): GameSummary[] {
    return read()
      .games.map(toSummary)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  getGame(id: number): GameRecord | null {
    return read().games.find((g) => g.id === id) ?? null;
  },
  saveGame(game: Omit<GameRecord, 'id'> & { id?: number }): GameRecord {
    const db = read();
    if (game.id && db.games.some((g) => g.id === game.id)) {
      const idx = db.games.findIndex((g) => g.id === game.id);
      const updated = { ...game, id: game.id } as GameRecord;
      db.games[idx] = updated;
      write(db);
      return updated;
    }
    const id = db.nextGameId++;
    const created = { ...game, id } as GameRecord;
    db.games.push(created);
    write(db);
    return created;
  },
  deleteGame(id: number): void {
    const db = read();
    db.games = db.games.filter((g) => g.id !== id);
    write(db);
  },
  setFavorite(id: number, favorite: boolean): void {
    const db = read();
    const g = db.games.find((x) => x.id === id);
    if (g) {
      g.favorite = favorite;
      write(db);
    }
  },
  ratingHistory(): RatingHistoryPoint[] {
    return read().ratingHistory;
  },
  pushRating(point: RatingHistoryPoint): void {
    const db = read();
    db.ratingHistory.push(point);
    db.profile.rating = point.rating;
    db.profile.ratingDeviation = point.ratingDeviation;
    write(db);
  },
  saveReview(input: SaveReviewInput): StoredReview {
    const db = read();
    const game = db.games.find((g) => g.id === input.gameId);
    const byPly = new Map((game?.moves ?? []).map((m) => [m.ply, m]));
    const moves: StoredReviewMove[] = input.moves.map((m) => {
      const ctx = byPly.get(m.ply);
      return {
        ply: m.ply,
        color: (ctx?.color ?? (m.ply % 2 === 1 ? 'white' : 'black')) as Color,
        san: ctx?.san ?? '',
        uci: ctx?.uci ?? '',
        fenBefore: ctx?.fenBefore ?? '',
        classification: m.classification as StoredReviewMove['classification'],
        epLost: m.epLost,
        accuracy: m.accuracy,
        bestMoveUci: m.bestMoveUci,
        bestMoveSan: m.bestMoveSan,
        evalBeforeCp: m.evalBeforeCp,
        evalBeforeMate: m.evalBeforeMate,
        pv: m.pv,
      };
    });
    const review: StoredReview = {
      gameId: input.gameId,
      engineVersion: input.engineVersion,
      depth: input.depth,
      multipv: input.multipv,
      playerRating: input.playerRating,
      createdAt: new Date().toISOString(),
      moves,
    };
    db.reviews[input.gameId] = review;
    if (game) {
      game.reviewed = true;
      game.accuracyWhite = input.accuracyWhite;
      game.accuracyBlack = input.accuracyBlack;
    }
    write(db);
    return review;
  },
  getReview(gameId: number): StoredReview | null {
    return read().reviews[gameId] ?? null;
  },
  listReviews(): StoredReview[] {
    return Object.values(read().reviews);
  },
  saveExercises(drafts: ExerciseDraft[]): number {
    const db = read();
    const existing = new Set(db.exercises.map((e) => `${e.fen}|${e.bestMoveUci}`));
    let inserted = 0;
    const now = new Date().toISOString();
    for (const d of drafts) {
      const key = `${d.fen}|${d.bestMoveUci}`;
      if (existing.has(key)) continue;
      existing.add(key);
      db.exercises.push({
        id: db.nextExerciseId++,
        createdAt: now,
        sourceGameId: d.sourceGameId,
        sourcePly: d.sourcePly,
        fen: d.fen,
        sideToMove: d.sideToMove,
        bestMoveUci: d.bestMoveUci,
        solution: d.solution,
        theme: d.theme,
        difficulty: d.difficulty,
        favorite: false,
        dueAt: null,
        ease: 2.5,
        intervalDays: 0,
        reps: 0,
      });
      inserted += 1;
    }
    write(db);
    return inserted;
  },
  listExercises(): TrainingExercise[] {
    return read().exercises.slice();
  },
  setExerciseFavorite(id: number, favorite: boolean): void {
    const db = read();
    const e = db.exercises.find((x) => x.id === id);
    if (e) {
      e.favorite = favorite;
      write(db);
    }
  },
  recordAttempt(input: RecordAttemptInput): TrainingExercise {
    const db = read();
    const e = db.exercises.find((x) => x.id === input.exerciseId);
    if (!e) throw new Error(`exercise ${input.exerciseId} not found`);
    e.ease = input.ease;
    e.intervalDays = input.intervalDays;
    e.reps = input.reps;
    e.dueAt = input.dueAt;
    write(db);
    return e;
  },
  reset(): void {
    write(defaultDb());
  },
};

function toSummary(g: GameRecord): GameSummary {
  return {
    id: g.id,
    createdAt: g.createdAt,
    whiteName: g.whiteName,
    blackName: g.blackName,
    result: g.result,
    termination: g.termination,
    humanColor: g.humanColor,
    botElo: g.bot?.targetElo ?? null,
    timePreset: g.timeControl.preset,
    openingName: g.openingName,
    moveCount: Math.ceil(g.moves.length / 2),
    favorite: g.favorite,
    reviewed: g.reviewed,
    accuracyWhite: summaryAcc(g, 'white'),
    accuracyBlack: summaryAcc(g, 'black'),
  };
}

// Accuracy is populated by the review pipeline; mock stores it on the record if present.
function summaryAcc(g: GameRecord, _color: 'white' | 'black'): number | null {
  const anyG = g as unknown as { accuracyWhite?: number; accuracyBlack?: number };
  return _color === 'white' ? (anyG.accuracyWhite ?? null) : (anyG.accuracyBlack ?? null);
}

function streak(games: GameRecord[]): number {
  let s = 0;
  for (let i = games.length - 1; i >= 0; i--) {
    const g = games[i]!;
    if (g.humanColor === null) continue;
    const won =
      (g.result === '1-0' && g.humanColor === 'white') ||
      (g.result === '0-1' && g.humanColor === 'black');
    if (won) s++;
    else break;
  }
  return s;
}

function bestStreak(games: GameRecord[]): number {
  let best = 0;
  let cur = 0;
  for (const g of games) {
    if (g.humanColor === null) continue;
    const won =
      (g.result === '1-0' && g.humanColor === 'white') ||
      (g.result === '0-1' && g.humanColor === 'black');
    if (won) {
      cur++;
      best = Math.max(best, cur);
    } else cur = 0;
  }
  return best;
}
