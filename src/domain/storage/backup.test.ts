import { describe, expect, it } from 'vitest';
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  BackupError,
  buildBackup,
  parseBackup,
  serializeBackup,
  type BackupParts,
} from './backup';
import type { AppSettings, UserProfile } from '@/types';

const profile: UserProfile = {
  id: 1,
  name: 'Jugador',
  avatar: null,
  rating: 1480,
  ratingDeviation: 120,
  ratingVolatility: 0.06,
  estimatedRating: 1400,
  createdAt: '2026-01-01T00:00:00Z',
};

const settings = { theme: 'dark', locale: 'es', reviewDepth: 18 } as unknown as AppSettings;

function parts(): BackupParts {
  return {
    profile,
    settings,
    games: [],
    reviews: [],
    exercises: [],
    ratingHistory: [{ at: '2026-01-01T00:00:00Z', rating: 1480, ratingDeviation: 120 }],
    exportedAt: '2026-06-01T00:00:00Z',
  };
}

describe('backup (de)serialization', () => {
  it('round-trips a snapshot through serialize → parse', () => {
    const snap = buildBackup(parts());
    expect(snap.format).toBe(BACKUP_FORMAT);
    expect(snap.version).toBe(BACKUP_VERSION);
    const back = parseBackup(serializeBackup(snap));
    expect(back.profile.rating).toBe(1480);
    expect(back.ratingHistory).toHaveLength(1);
    expect(back.exportedAt).toBe('2026-06-01T00:00:00Z');
  });

  it('rejects invalid JSON', () => {
    expect(() => parseBackup('{not json')).toThrow(BackupError);
  });

  it('rejects a document that is not a Chess Sagnelli backup', () => {
    expect(() => parseBackup(JSON.stringify({ hello: 'world' }))).toThrow(/Chess Sagnelli/);
  });

  it('rejects a backup from a newer format version', () => {
    const snap = { ...buildBackup(parts()), version: BACKUP_VERSION + 1 };
    expect(() => parseBackup(JSON.stringify(snap))).toThrow(/más reciente/);
  });

  it('rejects a backup with a missing section', () => {
    const snap = buildBackup(parts()) as unknown as Record<string, unknown>;
    delete snap.exercises;
    expect(() => parseBackup(JSON.stringify(snap))).toThrow(/exercises/);
  });
});
