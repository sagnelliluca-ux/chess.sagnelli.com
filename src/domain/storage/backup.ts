/**
 * Portable backup snapshot of all local data. Pure (de)serialization only —
 * no I/O. A backup is a single JSON document that round-trips the profile,
 * settings, games (with moves), reviews, exercises and rating history, so the
 * user can move their data between machines or keep an off-app copy.
 */
import type {
  AppSettings,
  GameRecord,
  RatingHistoryPoint,
  StoredReview,
  TrainingExercise,
  UserProfile,
} from '@/types';

export const BACKUP_FORMAT = 'chess-sagnelli-backup';
export const BACKUP_VERSION = 1;

export interface BackupSnapshot {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  profile: UserProfile;
  settings: AppSettings;
  games: GameRecord[];
  reviews: StoredReview[];
  exercises: TrainingExercise[];
  ratingHistory: RatingHistoryPoint[];
}

export interface BackupParts {
  profile: UserProfile;
  settings: AppSettings;
  games: GameRecord[];
  reviews: StoredReview[];
  exercises: TrainingExercise[];
  ratingHistory: RatingHistoryPoint[];
  exportedAt: string;
}

export class BackupError extends Error {}

export function buildBackup(parts: BackupParts): BackupSnapshot {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: parts.exportedAt,
    profile: parts.profile,
    settings: parts.settings,
    games: parts.games,
    reviews: parts.reviews,
    exercises: parts.exercises,
    ratingHistory: parts.ratingHistory,
  };
}

export function serializeBackup(snapshot: BackupSnapshot): string {
  return JSON.stringify(snapshot, null, 2);
}

export function parseBackup(text: string): BackupSnapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError('El archivo no es un JSON válido.');
  }
  if (typeof raw !== 'object' || raw === null) {
    throw new BackupError('El archivo de copia no tiene el formato esperado.');
  }
  const obj = raw as Record<string, unknown>;
  if (obj.format !== BACKUP_FORMAT) {
    throw new BackupError('No es un archivo de copia de Chess Sagnelli.');
  }
  if (typeof obj.version !== 'number' || obj.version > BACKUP_VERSION) {
    throw new BackupError('La copia procede de una versión más reciente de la app.');
  }
  for (const key of ['profile', 'settings', 'games', 'reviews', 'exercises', 'ratingHistory']) {
    if (!(key in obj)) throw new BackupError(`Falta la sección "${key}" en la copia.`);
  }
  if (
    !Array.isArray(obj.games) ||
    !Array.isArray(obj.reviews) ||
    !Array.isArray(obj.exercises) ||
    !Array.isArray(obj.ratingHistory)
  ) {
    throw new BackupError('Las secciones de la copia tienen un tipo inesperado.');
  }
  return obj as unknown as BackupSnapshot;
}
