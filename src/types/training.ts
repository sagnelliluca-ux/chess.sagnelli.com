/** Training exercise + spaced-repetition types (mirror the SQLite schema). */

export type TrainingTheme = 'mate' | 'tactic' | 'check' | 'endgame' | 'positional';

/** A spaced-repetition scheduling state (SM-2 derived). */
export interface SrsCard {
  ease: number;
  intervalDays: number;
  reps: number;
  dueAt: string | null;
}

/** A persisted training exercise. */
export interface TrainingExercise extends SrsCard {
  id: number;
  createdAt: string;
  sourceGameId: number | null;
  sourcePly: number | null;
  fen: string;
  sideToMove: 'w' | 'b';
  bestMoveUci: string;
  /** Best principal variation in UCI (the full solution line). */
  solution: string[];
  theme: TrainingTheme;
  difficulty: number;
  favorite: boolean;
}

/** A freshly generated exercise, not yet persisted (no id / scheduling). */
export interface ExerciseDraft {
  sourceGameId: number | null;
  sourcePly: number | null;
  fen: string;
  sideToMove: 'w' | 'b';
  bestMoveUci: string;
  solution: string[];
  theme: TrainingTheme;
  difficulty: number;
}

export interface TrainingAttempt {
  exerciseId: number;
  solved: boolean;
  moveUci: string | null;
  timeMs: number | null;
  hintsUsed: number;
}

/** How the solver graded themselves on an attempt (drives the SRS update). */
export type SrsGrade = 'again' | 'good' | 'easy';
