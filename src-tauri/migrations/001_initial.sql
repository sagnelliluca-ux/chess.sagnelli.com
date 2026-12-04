-- Migration 001 — initial schema.
-- Normalized store for profile, settings, games, moves, analyses, calibration,
-- training and the engine evaluation cache. Enough metadata is persisted to
-- reproduce any analysis (engine version + search parameters live on each run
-- and each cache entry).

CREATE TABLE users (
    id                INTEGER PRIMARY KEY,
    name              TEXT    NOT NULL,
    avatar            TEXT,
    rating            REAL    NOT NULL DEFAULT 1200,
    rating_deviation  REAL    NOT NULL DEFAULT 350,
    rating_volatility REAL    NOT NULL DEFAULT 0.06,
    estimated_rating  INTEGER NOT NULL DEFAULT 1200,
    created_at        TEXT    NOT NULL
);

-- Single JSON document row for app preferences (schema evolves freely).
CREATE TABLE settings (
    id   INTEGER PRIMARY KEY CHECK (id = 1),
    data TEXT    NOT NULL
);

CREATE TABLE games (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at      TEXT    NOT NULL,
    updated_at      TEXT    NOT NULL,
    white_name      TEXT    NOT NULL,
    black_name      TEXT    NOT NULL,
    human_color     TEXT,
    result          TEXT    NOT NULL DEFAULT '*',
    termination     TEXT    NOT NULL DEFAULT 'in_progress',
    tc_base         INTEGER NOT NULL DEFAULT 0,
    tc_increment    INTEGER NOT NULL DEFAULT 0,
    tc_preset       TEXT    NOT NULL DEFAULT 'unlimited',
    bot_target_elo  INTEGER,
    bot_estimated_elo INTEGER,
    bot_style       TEXT,
    bot_name        TEXT,
    start_fen       TEXT    NOT NULL,
    pgn             TEXT    NOT NULL DEFAULT '',
    eco_code        TEXT,
    opening_name    TEXT,
    favorite        INTEGER NOT NULL DEFAULT 0,
    reviewed        INTEGER NOT NULL DEFAULT 0,
    accuracy_white  REAL,
    accuracy_black  REAL
);
CREATE INDEX idx_games_created ON games(created_at DESC);
CREATE INDEX idx_games_favorite ON games(favorite);

CREATE TABLE game_moves (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id       INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    ply           INTEGER NOT NULL,
    san           TEXT    NOT NULL,
    uci           TEXT    NOT NULL,
    fen_before    TEXT    NOT NULL,
    fen_after     TEXT    NOT NULL,
    color         TEXT    NOT NULL,
    clock_ms      INTEGER,
    time_spent_ms INTEGER,
    UNIQUE(game_id, ply)
);
CREATE INDEX idx_moves_game ON game_moves(game_id);

CREATE TABLE engine_profiles (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    kind           TEXT    NOT NULL,
    name           TEXT    NOT NULL,
    engine_version TEXT,
    options_json   TEXT    NOT NULL DEFAULT '{}',
    created_at     TEXT    NOT NULL
);

CREATE TABLE analysis_runs (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id        INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    created_at     TEXT    NOT NULL,
    engine_version TEXT    NOT NULL,
    depth          INTEGER NOT NULL,
    multipv        INTEGER NOT NULL,
    movetime_ms    INTEGER,
    nodes          INTEGER,
    player_rating  INTEGER NOT NULL,
    status         TEXT    NOT NULL DEFAULT 'pending'
);
CREATE INDEX idx_runs_game ON analysis_runs(game_id);

CREATE TABLE move_analyses (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id          INTEGER NOT NULL REFERENCES analysis_runs(id) ON DELETE CASCADE,
    ply             INTEGER NOT NULL,
    classification  TEXT    NOT NULL,
    eval_before_cp  INTEGER,
    eval_before_mate INTEGER,
    eval_after_cp   INTEGER,
    eval_after_mate INTEGER,
    ep_before       REAL    NOT NULL,
    ep_after        REAL    NOT NULL,
    ep_lost         REAL    NOT NULL,
    best_move_uci   TEXT,
    best_move_san   TEXT,
    pv_json         TEXT,
    explanation     TEXT,
    accuracy        REAL,
    UNIQUE(run_id, ply)
);
CREATE INDEX idx_manalyses_run ON move_analyses(run_id);

CREATE TABLE elo_calibrations (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at     TEXT    NOT NULL,
    target_elo     INTEGER NOT NULL,
    engine_version TEXT    NOT NULL,
    config_json    TEXT    NOT NULL,
    games_played   INTEGER NOT NULL,
    score          REAL    NOT NULL,
    estimated_elo  REAL,
    ci_low         REAL,
    ci_high        REAL,
    notes          TEXT
);

CREATE TABLE training_exercises (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at     TEXT    NOT NULL,
    source_game_id INTEGER REFERENCES games(id) ON DELETE SET NULL,
    source_ply     INTEGER,
    fen            TEXT    NOT NULL,
    side_to_move   TEXT    NOT NULL,
    best_move_uci  TEXT    NOT NULL,
    solution_json  TEXT    NOT NULL DEFAULT '[]',
    theme          TEXT    NOT NULL,
    difficulty     INTEGER NOT NULL DEFAULT 1200,
    favorite       INTEGER NOT NULL DEFAULT 0,
    -- Spaced repetition scheduling.
    due_at         TEXT,
    ease           REAL    NOT NULL DEFAULT 2.5,
    interval_days  INTEGER NOT NULL DEFAULT 0,
    reps           INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_ex_theme ON training_exercises(theme);
CREATE INDEX idx_ex_due ON training_exercises(due_at);

CREATE TABLE training_attempts (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    exercise_id INTEGER NOT NULL REFERENCES training_exercises(id) ON DELETE CASCADE,
    created_at  TEXT    NOT NULL,
    solved      INTEGER NOT NULL,
    move_uci    TEXT,
    time_ms     INTEGER,
    hints_used  INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_attempts_ex ON training_attempts(exercise_id);

CREATE TABLE rating_history (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    at               TEXT    NOT NULL,
    rating           REAL    NOT NULL,
    rating_deviation REAL    NOT NULL,
    game_id          INTEGER REFERENCES games(id) ON DELETE SET NULL
);
CREATE INDEX idx_rating_at ON rating_history(at);

CREATE TABLE eval_cache (
    cache_key      TEXT    PRIMARY KEY,
    fen            TEXT    NOT NULL,
    engine_version TEXT    NOT NULL,
    depth          INTEGER NOT NULL,
    multipv        INTEGER NOT NULL,
    lines_json     TEXT    NOT NULL,
    created_at     TEXT    NOT NULL
);
CREATE INDEX idx_eval_fen ON eval_cache(fen);
