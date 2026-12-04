# Data Model (SQLite)

Local SQLite database in the platform app-data directory
(`com.sagnelli.chess/chess-sagnelli.db`). WAL mode, foreign keys on. Schema
version tracked with `PRAGMA user_version`; migrations in
`src-tauri/migrations/NNN_*.sql` applied in order on startup.

## Tables

- **users** — local profile (name, avatar, Glicko-2 rating/deviation/volatility,
  estimated rating for the EP model, created_at). Single row (id=1) by default.
- **settings** — single JSON document row of `AppSettings` (preferences evolve
  freely; typed on both sides).
- **games** — one row per game: players, human color, result, termination, time
  control, bot config, start FEN, PGN, ECO/opening, favorite, reviewed,
  per-side accuracy.
- **game_moves** — one row per ply: SAN, UCI, FEN before/after, color, clock and
  time spent. `UNIQUE(game_id, ply)`, cascade-deleted with the game.
- **engine_profiles** — saved engine configurations (kind, options JSON,
  version).
- **analysis_runs** — one row per Game Review run: engine version, depth,
  MultiPV, movetime/nodes, the player rating used, status. Enough to reproduce.
- **move_analyses** — per-ply analysis within a run: classification, eval
  before/after (cp + mate), EP before/after, EP lost, best move (UCI+SAN), PV
  lines JSON, explanation, accuracy. `UNIQUE(run_id, ply)`.
- **elo_calibrations** — calibration runs: target ELO, engine version, config,
  games played, score, estimated ELO, CI low/high, notes.
- **training_exercises** — generated exercises: source game/ply, FEN, side to
  move, best move, accepted solution(s) JSON, theme, difficulty, favorite, and
  spaced-repetition scheduling (due_at, ease, interval, reps).
- **training_attempts** — attempts per exercise: solved, move, time, hints used.
- **rating_history** — rating points over time (optionally linked to a game).
- **eval_cache** — engine evaluation cache keyed by
  `fen|version|depth|nodes|movetime|multipv|options`.

## Integrity & operations

- Primary keys on every table; foreign keys with `ON DELETE CASCADE` (moves,
  analyses, attempts) or `SET NULL` (rating/exercise source).
- Indexes on hot paths: games by date/favorite, moves by game, analyses by run,
  rating by time, exercises by theme/due, eval_cache by FEN.
- Writes that touch multiple tables (save game + moves) run in a transaction.
- Backups via `VACUUM INTO` (milestone 9); export/import of the user's data.

## Reproducibility

We store the engine version and every search parameter on each `analysis_runs`
row and each `eval_cache` key — not just the visible result — so an analysis can
be recomputed and compared.

## Privacy

Personal games and the database live only on the user's machine and are excluded
from git (`*.db`, `app-data/`). Nothing is uploaded.
