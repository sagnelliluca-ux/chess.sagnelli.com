/**
 * Data access facade. Routes to Rust/SQLite commands on desktop, or the
 * localStorage mock in the browser. The UI depends only on this module.
 */
import { isTauri } from '@/lib/platform';
import { invoke } from './ipc';
import { mockDb } from './mock/mockDb';
import { buildBackup, type BackupSnapshot } from '@/domain/storage/backup';
import type {
  AppSettings,
  ExerciseDraft,
  GameRecord,
  GameSummary,
  ProfileStats,
  RatingHistoryPoint,
  StoredReview,
  TrainingExercise,
  UserProfile,
} from '@/types';

/** Records one training attempt plus the resulting SRS schedule. */
export interface RecordAttemptInput {
  exerciseId: number;
  solved: boolean;
  moveUci: string | null;
  timeMs: number | null;
  hintsUsed: number;
  ease: number;
  intervalDays: number;
  reps: number;
  dueAt: string | null;
}

/** Payload to persist a Game Review (mirrors the Rust `SaveReviewInput`). */
export interface SaveReviewInput {
  gameId: number;
  engineVersion: string;
  depth: number;
  multipv: number;
  playerRating: number;
  accuracyWhite: number | null;
  accuracyBlack: number | null;
  moves: {
    ply: number;
    classification: string;
    epBefore: number;
    epAfter: number;
    epLost: number;
    accuracy: number | null;
    bestMoveUci: string | null;
    bestMoveSan: string | null;
    evalBeforeCp: number | null;
    evalBeforeMate: number | null;
    evalAfterCp: number | null;
    evalAfterMate: number | null;
    pv: string[];
  }[];
}

export const dataService = {
  async getProfile(): Promise<UserProfile> {
    return isTauri() ? invoke('get_profile') : mockDb.getProfile();
  },
  async updateProfile(patch: Partial<UserProfile>): Promise<UserProfile> {
    return isTauri() ? invoke('update_profile', { patch }) : mockDb.updateProfile(patch);
  },
  async getSettings(): Promise<AppSettings> {
    return isTauri() ? invoke('get_settings') : mockDb.getSettings();
  },
  async updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
    return isTauri() ? invoke('update_settings', { patch }) : mockDb.updateSettings(patch);
  },
  async getStats(): Promise<ProfileStats> {
    return isTauri() ? invoke('get_stats') : mockDb.getStats();
  },
  async listGames(): Promise<GameSummary[]> {
    return isTauri() ? invoke('list_games') : mockDb.listGames();
  },
  async getGame(id: number): Promise<GameRecord | null> {
    return isTauri() ? invoke('get_game', { id }) : mockDb.getGame(id);
  },
  async saveGame(game: Omit<GameRecord, 'id'> & { id?: number }): Promise<GameRecord> {
    return isTauri() ? invoke('save_game', { game }) : mockDb.saveGame(game);
  },
  async deleteGame(id: number): Promise<void> {
    if (isTauri()) await invoke('delete_game', { id });
    else mockDb.deleteGame(id);
  },
  async setFavorite(id: number, favorite: boolean): Promise<void> {
    if (isTauri()) await invoke('set_favorite', { id, favorite });
    else mockDb.setFavorite(id, favorite);
  },
  async ratingHistory(): Promise<RatingHistoryPoint[]> {
    return isTauri() ? invoke('rating_history') : mockDb.ratingHistory();
  },
  async pushRating(point: RatingHistoryPoint): Promise<void> {
    if (isTauri()) await invoke('push_rating', { point });
    else mockDb.pushRating(point);
  },
  async saveReview(review: SaveReviewInput): Promise<StoredReview> {
    return isTauri() ? invoke('save_review', { review }) : mockDb.saveReview(review);
  },
  async getReview(gameId: number): Promise<StoredReview | null> {
    return isTauri() ? invoke('get_review', { gameId }) : mockDb.getReview(gameId);
  },
  async listReviews(): Promise<StoredReview[]> {
    return isTauri() ? invoke('list_reviews') : mockDb.listReviews();
  },
  async saveExercises(drafts: ExerciseDraft[]): Promise<number> {
    return isTauri() ? invoke('save_exercises', { drafts }) : mockDb.saveExercises(drafts);
  },
  async listExercises(): Promise<TrainingExercise[]> {
    return isTauri() ? invoke('list_exercises') : mockDb.listExercises();
  },
  async setExerciseFavorite(id: number, favorite: boolean): Promise<void> {
    if (isTauri()) await invoke('set_exercise_favorite', { id, favorite });
    else mockDb.setExerciseFavorite(id, favorite);
  },
  async recordAttempt(attempt: RecordAttemptInput): Promise<TrainingExercise> {
    return isTauri() ? invoke('record_attempt', { attempt }) : mockDb.recordAttempt(attempt);
  },

  /** Gather all local data into a portable backup snapshot. */
  async exportAll(): Promise<BackupSnapshot> {
    const [profile, settings, summaries, reviews, exercises, ratingHistory] = await Promise.all([
      this.getProfile(),
      this.getSettings(),
      this.listGames(),
      this.listReviews(),
      this.listExercises(),
      this.ratingHistory(),
    ]);
    const games = (await Promise.all(summaries.map((s) => this.getGame(s.id)))).filter(
      (g): g is GameRecord => g !== null,
    );
    return buildBackup({
      profile,
      settings,
      games,
      reviews,
      exercises,
      ratingHistory,
      exportedAt: new Date().toISOString(),
    });
  },

  /**
   * Restore from a backup. Games get fresh ids (remapped onto exercises), the
   * profile, settings and rating history are restored, and exercises are
   * re-saved. Reviews are intentionally NOT re-imported: they are recomputed by
   * re-running Game Review, which keeps analysis tied to the current engine.
   * Returns how many games and exercises were restored.
   */
  async importAll(snapshot: BackupSnapshot): Promise<{ games: number; exercises: number }> {
    const idMap = new Map<number, number>();
    for (const g of snapshot.games) {
      const { id: oldId, ...rest } = g;
      const saved = await this.saveGame({ ...rest });
      idMap.set(oldId, saved.id);
    }
    for (const point of snapshot.ratingHistory) {
      await this.pushRating(point);
    }
    const drafts = snapshot.exercises.map((e) => ({
      sourceGameId: e.sourceGameId !== null ? idMap.get(e.sourceGameId) ?? null : null,
      sourcePly: e.sourcePly,
      fen: e.fen,
      sideToMove: e.sideToMove,
      bestMoveUci: e.bestMoveUci,
      solution: e.solution,
      theme: e.theme,
      difficulty: e.difficulty,
    }));
    const exercises = drafts.length ? await this.saveExercises(drafts) : 0;
    // Restore the profile last so its rating is not overwritten by pushRating.
    await this.updateProfile(snapshot.profile);
    await this.updateSettings(snapshot.settings);
    return { games: snapshot.games.length, exercises };
  },
};
