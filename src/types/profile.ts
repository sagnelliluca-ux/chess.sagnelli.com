import type { MoveClassification } from './game';

export interface UserProfile {
  id: number;
  name: string;
  avatar: string | null;
  /** Internal Glicko-2 rating (app rating, not FIDE). */
  rating: number;
  ratingDeviation: number;
  ratingVolatility: number;
  /** Self-reported/estimated rating used by the Expected-Points model. */
  estimatedRating: number;
  createdAt: string;
}

export interface ProfileStats {
  gamesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  currentStreak: number;
  bestStreak: number;
  averageAccuracy: number | null;
}

export interface RatingHistoryPoint {
  at: string;
  rating: number;
  ratingDeviation: number;
}

export interface AppSettings {
  theme: 'light' | 'dark';
  locale: 'es' | 'en';
  boardTheme: string;
  pieceSet: string;
  showCoordinates: boolean;
  showLegalMoves: boolean;
  showLastMove: boolean;
  animationMs: number;
  soundEnabled: boolean;
  autoFlip: boolean;
  confirmResign: boolean;
  /** Engine resource budget. */
  analysisThreads: number;
  analysisHashMb: number;
  playThreads: number;
  playHashMb: number;
  /** Default analysis depth for Game Review. */
  reviewDepth: number;
  reviewMultiPv: number;
}

export type ClassificationCounts = Record<MoveClassification, number>;
