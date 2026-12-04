/**
 * Data access facade. Routes to Rust/SQLite commands on desktop, or the
 * localStorage mock in the browser. The UI depends only on this module.
 */
import { isTauri } from '@/lib/platform';
import { invoke } from './ipc';
import { mockDb } from './mock/mockDb';
import type {
  AppSettings,
  GameRecord,
  GameSummary,
  ProfileStats,
  RatingHistoryPoint,
  UserProfile,
} from '@/types';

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
};
