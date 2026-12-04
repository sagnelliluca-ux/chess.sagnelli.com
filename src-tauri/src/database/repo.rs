//! Repository queries over the SQLite schema. Pure data access; no engine
//! logic. All functions take `&Db` and lock the connection internally.

use super::{now_iso, Db};
use crate::error::{AppError, AppResult};
use crate::models::*;
use rusqlite::{params, OptionalExtension, Row};
use serde_json::Value;

// ---------- Profile ----------

pub fn get_profile(db: &Db) -> AppResult<UserProfile> {
    let conn = db.conn.lock().unwrap();
    let p = conn.query_row(
        "SELECT id, name, avatar, rating, rating_deviation, rating_volatility, estimated_rating, created_at
         FROM users WHERE id = 1",
        [],
        |r| {
            Ok(UserProfile {
                id: r.get(0)?,
                name: r.get(1)?,
                avatar: r.get(2)?,
                rating: r.get(3)?,
                rating_deviation: r.get(4)?,
                rating_volatility: r.get(5)?,
                estimated_rating: r.get(6)?,
                created_at: r.get(7)?,
            })
        },
    )?;
    Ok(p)
}

pub fn update_profile(db: &Db, patch: &Value) -> AppResult<UserProfile> {
    {
        let conn = db.conn.lock().unwrap();
        if let Some(v) = patch.get("name").and_then(Value::as_str) {
            conn.execute("UPDATE users SET name = ?1 WHERE id = 1", params![v])?;
        }
        if patch.get("avatar").is_some() {
            let avatar = patch.get("avatar").and_then(Value::as_str);
            conn.execute("UPDATE users SET avatar = ?1 WHERE id = 1", params![avatar])?;
        }
        if let Some(v) = patch.get("rating").and_then(Value::as_f64) {
            conn.execute("UPDATE users SET rating = ?1 WHERE id = 1", params![v])?;
        }
        if let Some(v) = patch.get("ratingDeviation").and_then(Value::as_f64) {
            conn.execute(
                "UPDATE users SET rating_deviation = ?1 WHERE id = 1",
                params![v],
            )?;
        }
        if let Some(v) = patch.get("ratingVolatility").and_then(Value::as_f64) {
            conn.execute(
                "UPDATE users SET rating_volatility = ?1 WHERE id = 1",
                params![v],
            )?;
        }
        if let Some(v) = patch.get("estimatedRating").and_then(Value::as_i64) {
            conn.execute(
                "UPDATE users SET estimated_rating = ?1 WHERE id = 1",
                params![v],
            )?;
        }
    }
    get_profile(db)
}

// ---------- Settings (JSON document) ----------

pub fn get_settings(db: &Db) -> AppResult<AppSettings> {
    let conn = db.conn.lock().unwrap();
    let data: String =
        conn.query_row("SELECT data FROM settings WHERE id = 1", [], |r| r.get(0))?;
    Ok(serde_json::from_str(&data)?)
}

pub fn update_settings(db: &Db, patch: &Value) -> AppResult<AppSettings> {
    let current = get_settings(db)?;
    let mut merged = serde_json::to_value(&current)?;
    if let (Some(obj), Some(p)) = (merged.as_object_mut(), patch.as_object()) {
        for (k, v) in p {
            obj.insert(k.clone(), v.clone());
        }
    }
    let settings: AppSettings = serde_json::from_value(merged)?;
    let data = serde_json::to_string(&settings)?;
    let conn = db.conn.lock().unwrap();
    conn.execute("UPDATE settings SET data = ?1 WHERE id = 1", params![data])?;
    Ok(settings)
}

// ---------- Stats ----------

pub fn get_stats(db: &Db) -> AppResult<ProfileStats> {
    let conn = db.conn.lock().unwrap();
    let mut stmt = conn.prepare(
        "SELECT result, human_color, accuracy_white, accuracy_black
         FROM games WHERE result != '*' AND human_color IS NOT NULL
         ORDER BY created_at ASC",
    )?;
    let rows: Vec<(String, String, Option<f64>, Option<f64>)> = stmt
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))?
        .collect::<Result<_, _>>()?;

    let mut stats = ProfileStats::default();
    let mut accs: Vec<f64> = Vec::new();
    let mut cur = 0i64;
    let mut best = 0i64;
    for (result, color, acc_w, acc_b) in &rows {
        stats.games_played += 1;
        let won = (result == "1-0" && color == "white") || (result == "0-1" && color == "black");
        let lost = (result == "1-0" && color == "black") || (result == "0-1" && color == "white");
        if result == "1/2-1/2" {
            stats.draws += 1;
            cur = 0;
        } else if won {
            stats.wins += 1;
            cur += 1;
            best = best.max(cur);
        } else if lost {
            stats.losses += 1;
            cur = 0;
        }
        let acc = if color == "white" { acc_w } else { acc_b };
        if let Some(a) = acc {
            accs.push(*a);
        }
    }
    // Current streak = trailing wins.
    let mut trailing = 0i64;
    for (result, color, _, _) in rows.iter().rev() {
        let won = (result == "1-0" && color == "white") || (result == "0-1" && color == "black");
        if won {
            trailing += 1;
        } else {
            break;
        }
    }
    stats.current_streak = trailing;
    stats.best_streak = best;
    stats.average_accuracy = if accs.is_empty() {
        None
    } else {
        Some(accs.iter().sum::<f64>() / accs.len() as f64)
    };
    Ok(stats)
}

// ---------- Games ----------

fn summary_from_row(r: &Row) -> rusqlite::Result<GameSummary> {
    Ok(GameSummary {
        id: r.get("id")?,
        created_at: r.get("created_at")?,
        white_name: r.get("white_name")?,
        black_name: r.get("black_name")?,
        result: r.get("result")?,
        termination: r.get("termination")?,
        human_color: r.get("human_color")?,
        bot_elo: r.get("bot_target_elo")?,
        time_preset: r.get("tc_preset")?,
        opening_name: r.get("opening_name")?,
        move_count: r.get("move_count")?,
        favorite: r.get::<_, i64>("favorite")? != 0,
        reviewed: r.get::<_, i64>("reviewed")? != 0,
        accuracy_white: r.get("accuracy_white")?,
        accuracy_black: r.get("accuracy_black")?,
    })
}

pub fn list_games(db: &Db) -> AppResult<Vec<GameSummary>> {
    let conn = db.conn.lock().unwrap();
    let mut stmt = conn.prepare(
        "SELECT g.id, g.created_at, g.white_name, g.black_name, g.result, g.termination,
                g.human_color, g.bot_target_elo, g.tc_preset, g.opening_name,
                g.favorite, g.reviewed, g.accuracy_white, g.accuracy_black,
                (SELECT COUNT(*) FROM game_moves m WHERE m.game_id = g.id) AS move_count
         FROM games g
         ORDER BY g.created_at DESC",
    )?;
    let rows = stmt
        .query_map([], summary_from_row)?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

pub fn get_game(db: &Db, id: i64) -> AppResult<Option<GameRecord>> {
    let conn = db.conn.lock().unwrap();
    let game = conn
        .query_row(
            "SELECT id, created_at, updated_at, white_name, black_name, human_color, result,
                    termination, tc_base, tc_increment, tc_preset, bot_target_elo,
                    bot_estimated_elo, bot_style, bot_name, start_fen, pgn, eco_code,
                    opening_name, favorite, reviewed, accuracy_white, accuracy_black
             FROM games WHERE id = ?1",
            params![id],
            |r| {
                let bot = match r.get::<_, Option<i64>>("bot_target_elo")? {
                    Some(target) => Some(BotConfig {
                        target_elo: target,
                        estimated_elo: r.get("bot_estimated_elo")?,
                        style: r.get::<_, Option<String>>("bot_style")?.unwrap_or_default(),
                        name: r.get::<_, Option<String>>("bot_name")?.unwrap_or_default(),
                    }),
                    None => None,
                };
                Ok(GameRecord {
                    id: r.get("id")?,
                    created_at: r.get("created_at")?,
                    updated_at: r.get("updated_at")?,
                    white_name: r.get("white_name")?,
                    black_name: r.get("black_name")?,
                    human_color: r.get("human_color")?,
                    result: r.get("result")?,
                    termination: r.get("termination")?,
                    time_control: TimeControl {
                        base_seconds: r.get("tc_base")?,
                        increment_seconds: r.get("tc_increment")?,
                        preset: r.get("tc_preset")?,
                    },
                    bot,
                    start_fen: r.get("start_fen")?,
                    pgn: r.get("pgn")?,
                    moves: Vec::new(),
                    eco_code: r.get("eco_code")?,
                    opening_name: r.get("opening_name")?,
                    favorite: r.get::<_, i64>("favorite")? != 0,
                    reviewed: r.get::<_, i64>("reviewed")? != 0,
                    accuracy_white: r.get("accuracy_white")?,
                    accuracy_black: r.get("accuracy_black")?,
                })
            },
        )
        .optional()?;

    let Some(mut game) = game else {
        return Ok(None);
    };

    let mut stmt = conn.prepare(
        "SELECT ply, san, uci, fen_before, fen_after, color, clock_ms, time_spent_ms
         FROM game_moves WHERE game_id = ?1 ORDER BY ply ASC",
    )?;
    game.moves = stmt
        .query_map(params![id], |r| {
            Ok(MoveRecord {
                ply: r.get(0)?,
                san: r.get(1)?,
                uci: r.get(2)?,
                fen_before: r.get(3)?,
                fen_after: r.get(4)?,
                color: r.get(5)?,
                clock_ms: r.get(6)?,
                time_spent_ms: r.get(7)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(Some(game))
}

pub fn save_game(db: &Db, game: &GameRecord) -> AppResult<GameRecord> {
    let now = now_iso();
    let mut conn = db.conn.lock().unwrap();
    let tx = conn.transaction()?;

    let (target, est, style, name) = match &game.bot {
        Some(b) => (
            Some(b.target_elo),
            b.estimated_elo,
            Some(b.style.clone()),
            Some(b.name.clone()),
        ),
        None => (None, None, None, None),
    };

    let id = if game.id > 0 {
        tx.execute(
            "UPDATE games SET updated_at=?1, white_name=?2, black_name=?3, human_color=?4,
                result=?5, termination=?6, tc_base=?7, tc_increment=?8, tc_preset=?9,
                bot_target_elo=?10, bot_estimated_elo=?11, bot_style=?12, bot_name=?13,
                start_fen=?14, pgn=?15, eco_code=?16, opening_name=?17, favorite=?18,
                reviewed=?19, accuracy_white=?20, accuracy_black=?21
             WHERE id=?22",
            params![
                now,
                game.white_name,
                game.black_name,
                game.human_color,
                game.result,
                game.termination,
                game.time_control.base_seconds,
                game.time_control.increment_seconds,
                game.time_control.preset,
                target,
                est,
                style,
                name,
                game.start_fen,
                game.pgn,
                game.eco_code,
                game.opening_name,
                game.favorite as i64,
                game.reviewed as i64,
                game.accuracy_white,
                game.accuracy_black,
                game.id,
            ],
        )?;
        tx.execute(
            "DELETE FROM game_moves WHERE game_id = ?1",
            params![game.id],
        )?;
        game.id
    } else {
        let created = if game.created_at.is_empty() {
            now.clone()
        } else {
            game.created_at.clone()
        };
        tx.execute(
            "INSERT INTO games (created_at, updated_at, white_name, black_name, human_color,
                result, termination, tc_base, tc_increment, tc_preset, bot_target_elo,
                bot_estimated_elo, bot_style, bot_name, start_fen, pgn, eco_code, opening_name,
                favorite, reviewed, accuracy_white, accuracy_black)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22)",
            params![
                created,
                now,
                game.white_name,
                game.black_name,
                game.human_color,
                game.result,
                game.termination,
                game.time_control.base_seconds,
                game.time_control.increment_seconds,
                game.time_control.preset,
                target,
                est,
                style,
                name,
                game.start_fen,
                game.pgn,
                game.eco_code,
                game.opening_name,
                game.favorite as i64,
                game.reviewed as i64,
                game.accuracy_white,
                game.accuracy_black,
            ],
        )?;
        tx.last_insert_rowid()
    };

    {
        let mut stmt = tx.prepare(
            "INSERT INTO game_moves (game_id, ply, san, uci, fen_before, fen_after, color, clock_ms, time_spent_ms)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)",
        )?;
        for m in &game.moves {
            stmt.execute(params![
                id,
                m.ply,
                m.san,
                m.uci,
                m.fen_before,
                m.fen_after,
                m.color,
                m.clock_ms,
                m.time_spent_ms,
            ])?;
        }
    }

    tx.commit()?;
    drop(conn);
    get_game(db, id)?.ok_or_else(|| AppError::NotFound(format!("game {id} after save")))
}

pub fn delete_game(db: &Db, id: i64) -> AppResult<()> {
    let conn = db.conn.lock().unwrap();
    conn.execute("DELETE FROM games WHERE id = ?1", params![id])?;
    Ok(())
}

pub fn set_favorite(db: &Db, id: i64, favorite: bool) -> AppResult<()> {
    let conn = db.conn.lock().unwrap();
    conn.execute(
        "UPDATE games SET favorite = ?1 WHERE id = ?2",
        params![favorite as i64, id],
    )?;
    Ok(())
}

// ---------- Rating history ----------

pub fn rating_history(db: &Db) -> AppResult<Vec<RatingHistoryPoint>> {
    let conn = db.conn.lock().unwrap();
    let mut stmt = conn.prepare(
        "SELECT at, rating, rating_deviation FROM rating_history ORDER BY at ASC, id ASC",
    )?;
    let rows = stmt
        .query_map([], |r| {
            Ok(RatingHistoryPoint {
                at: r.get(0)?,
                rating: r.get(1)?,
                rating_deviation: r.get(2)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

pub fn push_rating(db: &Db, point: &RatingHistoryPoint) -> AppResult<()> {
    let conn = db.conn.lock().unwrap();
    conn.execute(
        "INSERT INTO rating_history (at, rating, rating_deviation, game_id) VALUES (?1,?2,?3,NULL)",
        params![point.at, point.rating, point.rating_deviation],
    )?;
    conn.execute(
        "UPDATE users SET rating = ?1, rating_deviation = ?2 WHERE id = 1",
        params![point.rating, point.rating_deviation],
    )?;
    Ok(())
}

// ---------- Game Review persistence (analysis_runs + move_analyses) ----------

/// Persist a Game Review: one `analysis_runs` row and its `move_analyses`,
/// and stamp the game as reviewed with the per-side accuracies. Returns the
/// stored review (joined with move context) for immediate use.
pub fn save_review(db: &Db, input: &SaveReviewInput) -> AppResult<StoredReview> {
    let now = now_iso();
    let mut conn = db.conn.lock().unwrap();
    let tx = conn.transaction()?;

    tx.execute(
        "INSERT INTO analysis_runs
            (game_id, created_at, engine_version, depth, multipv, movetime_ms, nodes,
             player_rating, status)
         VALUES (?1,?2,?3,?4,?5,NULL,NULL,?6,'complete')",
        params![
            input.game_id,
            now,
            input.engine_version,
            input.depth,
            input.multipv,
            input.player_rating,
        ],
    )?;
    let run_id = tx.last_insert_rowid();

    {
        let mut stmt = tx.prepare(
            "INSERT INTO move_analyses
                (run_id, ply, classification, eval_before_cp, eval_before_mate,
                 eval_after_cp, eval_after_mate, ep_before, ep_after, ep_lost,
                 best_move_uci, best_move_san, pv_json, explanation, accuracy)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,NULL,?14)",
        )?;
        for m in &input.moves {
            let pv_json = serde_json::to_string(&m.pv).unwrap_or_else(|_| "[]".into());
            stmt.execute(params![
                run_id,
                m.ply,
                m.classification,
                m.eval_before_cp,
                m.eval_before_mate,
                m.eval_after_cp,
                m.eval_after_mate,
                m.ep_before,
                m.ep_after,
                m.ep_lost,
                m.best_move_uci,
                m.best_move_san,
                pv_json,
                m.accuracy,
            ])?;
        }
    }

    tx.execute(
        "UPDATE games SET reviewed = 1, accuracy_white = ?1, accuracy_black = ?2, updated_at = ?3
         WHERE id = ?4",
        params![
            input.accuracy_white,
            input.accuracy_black,
            now,
            input.game_id
        ],
    )?;

    tx.commit()?;
    drop(conn);
    get_review(db, input.game_id)?
        .ok_or_else(|| AppError::NotFound(format!("review for game {}", input.game_id)))
}

fn read_review_run(db: &Db, game_id: i64, run_id: i64) -> AppResult<Option<StoredReview>> {
    let conn = db.conn.lock().unwrap();
    let head = conn
        .query_row(
            "SELECT created_at, engine_version, depth, multipv, player_rating
             FROM analysis_runs WHERE id = ?1",
            params![run_id],
            |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, i64>(2)?,
                    r.get::<_, i64>(3)?,
                    r.get::<_, i64>(4)?,
                ))
            },
        )
        .optional()?;
    let Some((created_at, engine_version, depth, multipv, player_rating)) = head else {
        return Ok(None);
    };

    let mut stmt = conn.prepare(
        "SELECT ma.ply, gm.color, gm.san, gm.uci, gm.fen_before, ma.classification, ma.ep_lost,
                ma.accuracy, ma.best_move_uci, ma.best_move_san, ma.eval_before_cp,
                ma.eval_before_mate, ma.pv_json
         FROM move_analyses ma
         LEFT JOIN game_moves gm ON gm.game_id = ?1 AND gm.ply = ma.ply
         WHERE ma.run_id = ?2
         ORDER BY ma.ply ASC",
    )?;
    let moves = stmt
        .query_map(params![game_id, run_id], |r| {
            let pv_json: Option<String> = r.get(12)?;
            let pv: Vec<String> = pv_json
                .and_then(|s| serde_json::from_str(&s).ok())
                .unwrap_or_default();
            Ok(StoredReviewMove {
                ply: r.get(0)?,
                color: r
                    .get::<_, Option<String>>(1)?
                    .unwrap_or_else(|| "white".into()),
                san: r.get::<_, Option<String>>(2)?.unwrap_or_default(),
                uci: r.get::<_, Option<String>>(3)?.unwrap_or_default(),
                fen_before: r.get::<_, Option<String>>(4)?.unwrap_or_default(),
                classification: r.get(5)?,
                ep_lost: r.get(6)?,
                accuracy: r.get(7)?,
                best_move_uci: r.get(8)?,
                best_move_san: r.get(9)?,
                eval_before_cp: r.get(10)?,
                eval_before_mate: r.get(11)?,
                pv,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(Some(StoredReview {
        game_id,
        engine_version,
        depth,
        multipv,
        player_rating,
        created_at,
        moves,
    }))
}

/// The most recent review for a game, if any.
pub fn get_review(db: &Db, game_id: i64) -> AppResult<Option<StoredReview>> {
    let run_id = {
        let conn = db.conn.lock().unwrap();
        conn.query_row(
            "SELECT id FROM analysis_runs WHERE game_id = ?1 ORDER BY id DESC LIMIT 1",
            params![game_id],
            |r| r.get::<_, i64>(0),
        )
        .optional()?
    };
    match run_id {
        Some(rid) => read_review_run(db, game_id, rid),
        None => Ok(None),
    }
}

/// The most recent review for every reviewed game (for statistics).
pub fn list_reviews(db: &Db) -> AppResult<Vec<StoredReview>> {
    let pairs: Vec<(i64, i64)> = {
        let conn = db.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT game_id, MAX(id) FROM analysis_runs GROUP BY game_id ORDER BY game_id ASC",
        )?;
        let rows = stmt
            .query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?)))?
            .collect::<Result<Vec<_>, _>>()?;
        rows
    };
    let mut out = Vec::with_capacity(pairs.len());
    for (game_id, run_id) in pairs {
        if let Some(review) = read_review_run(db, game_id, run_id)? {
            out.push(review);
        }
    }
    Ok(out)
}

// ---------- Training ----------

fn exercise_from_row(r: &Row) -> rusqlite::Result<TrainingExercise> {
    let solution_json: String = r.get("solution_json")?;
    let solution: Vec<String> = serde_json::from_str(&solution_json).unwrap_or_default();
    Ok(TrainingExercise {
        id: r.get("id")?,
        created_at: r.get("created_at")?,
        source_game_id: r.get("source_game_id")?,
        source_ply: r.get("source_ply")?,
        fen: r.get("fen")?,
        side_to_move: r.get("side_to_move")?,
        best_move_uci: r.get("best_move_uci")?,
        solution,
        theme: r.get("theme")?,
        difficulty: r.get("difficulty")?,
        favorite: r.get::<_, i64>("favorite")? != 0,
        due_at: r.get("due_at")?,
        ease: r.get("ease")?,
        interval_days: r.get("interval_days")?,
        reps: r.get("reps")?,
    })
}

/// Persist freshly generated exercises, skipping positions already stored for
/// the same source move (so regenerating does not create duplicates). Returns
/// the number actually inserted.
pub fn save_exercises(db: &Db, drafts: &[ExerciseDraft]) -> AppResult<i64> {
    let now = now_iso();
    let mut conn = db.conn.lock().unwrap();
    let tx = conn.transaction()?;
    let mut inserted = 0i64;
    {
        let mut exists = tx.prepare(
            "SELECT 1 FROM training_exercises WHERE fen = ?1 AND best_move_uci = ?2 LIMIT 1",
        )?;
        let mut insert = tx.prepare(
            "INSERT INTO training_exercises
                (created_at, source_game_id, source_ply, fen, side_to_move, best_move_uci,
                 solution_json, theme, difficulty, favorite, due_at, ease, interval_days, reps)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,0,NULL,2.5,0,0)",
        )?;
        for d in drafts {
            let dup = exists
                .query_row(params![d.fen, d.best_move_uci], |_| Ok(()))
                .optional()?
                .is_some();
            if dup {
                continue;
            }
            let solution_json = serde_json::to_string(&d.solution).unwrap_or_else(|_| "[]".into());
            insert.execute(params![
                now,
                d.source_game_id,
                d.source_ply,
                d.fen,
                d.side_to_move,
                d.best_move_uci,
                solution_json,
                d.theme,
                d.difficulty,
            ])?;
            inserted += 1;
        }
    }
    tx.commit()?;
    Ok(inserted)
}

pub fn list_exercises(db: &Db) -> AppResult<Vec<TrainingExercise>> {
    let conn = db.conn.lock().unwrap();
    let mut stmt = conn.prepare(
        "SELECT id, created_at, source_game_id, source_ply, fen, side_to_move, best_move_uci,
                solution_json, theme, difficulty, favorite, due_at, ease, interval_days, reps
         FROM training_exercises
         ORDER BY (due_at IS NULL) DESC, due_at ASC, id ASC",
    )?;
    let rows = stmt
        .query_map([], exercise_from_row)?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

pub fn set_exercise_favorite(db: &Db, id: i64, favorite: bool) -> AppResult<()> {
    let conn = db.conn.lock().unwrap();
    conn.execute(
        "UPDATE training_exercises SET favorite = ?1 WHERE id = ?2",
        params![favorite as i64, id],
    )?;
    Ok(())
}

/// Record an attempt and apply the (client-computed) SRS schedule to the card.
pub fn record_attempt(db: &Db, input: &RecordAttemptInput) -> AppResult<TrainingExercise> {
    let now = now_iso();
    let mut conn = db.conn.lock().unwrap();
    let tx = conn.transaction()?;
    tx.execute(
        "INSERT INTO training_attempts
            (exercise_id, created_at, solved, move_uci, time_ms, hints_used)
         VALUES (?1,?2,?3,?4,?5,?6)",
        params![
            input.exercise_id,
            now,
            input.solved as i64,
            input.move_uci,
            input.time_ms,
            input.hints_used,
        ],
    )?;
    tx.execute(
        "UPDATE training_exercises
            SET ease = ?1, interval_days = ?2, reps = ?3, due_at = ?4
         WHERE id = ?5",
        params![
            input.ease,
            input.interval_days,
            input.reps,
            input.due_at,
            input.exercise_id,
        ],
    )?;
    tx.commit()?;
    drop(conn);
    let conn = db.conn.lock().unwrap();
    conn.query_row(
        "SELECT id, created_at, source_game_id, source_ply, fen, side_to_move, best_move_uci,
                solution_json, theme, difficulty, favorite, due_at, ease, interval_days, reps
         FROM training_exercises WHERE id = ?1",
        params![input.exercise_id],
        exercise_from_row,
    )
    .optional()?
    .ok_or_else(|| AppError::NotFound(format!("exercise {}", input.exercise_id)))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::Db;

    fn sample_game() -> GameRecord {
        GameRecord {
            id: 0,
            created_at: String::new(),
            updated_at: String::new(),
            white_name: "Jugador".into(),
            black_name: "Bot 1500".into(),
            human_color: Some("white".into()),
            result: "1-0".into(),
            termination: "checkmate".into(),
            time_control: TimeControl {
                base_seconds: 300,
                increment_seconds: 3,
                preset: "blitz".into(),
            },
            bot: Some(BotConfig {
                target_elo: 1500,
                estimated_elo: Some(1480),
                style: "balanced".into(),
                name: "Bot 1500".into(),
            }),
            start_fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1".into(),
            pgn: "1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0".into(),
            moves: vec![MoveRecord {
                ply: 1,
                san: "e4".into(),
                uci: "e2e4".into(),
                fen_before: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1".into(),
                fen_after: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1".into(),
                color: "white".into(),
                clock_ms: Some(300_000),
                time_spent_ms: Some(1200),
            }],
            eco_code: Some("C20".into()),
            opening_name: Some("King's Pawn".into()),
            favorite: false,
            reviewed: false,
            accuracy_white: Some(88.5),
            accuracy_black: Some(42.0),
        }
    }

    #[test]
    fn save_and_load_game_roundtrips() {
        let db = Db::open_in_memory().unwrap();
        let saved = save_game(&db, &sample_game()).unwrap();
        assert!(saved.id > 0);
        let loaded = get_game(&db, saved.id).unwrap().unwrap();
        assert_eq!(loaded.moves.len(), 1);
        assert_eq!(loaded.result, "1-0");
        assert_eq!(loaded.bot.unwrap().target_elo, 1500);
    }

    #[test]
    fn stats_count_wins_and_streaks() {
        let db = Db::open_in_memory().unwrap();
        save_game(&db, &sample_game()).unwrap();
        let stats = get_stats(&db).unwrap();
        assert_eq!(stats.games_played, 1);
        assert_eq!(stats.wins, 1);
        assert_eq!(stats.current_streak, 1);
    }

    #[test]
    fn settings_patch_merges() {
        let db = Db::open_in_memory().unwrap();
        let patch = serde_json::json!({ "soundEnabled": false, "reviewDepth": 22 });
        let updated = update_settings(&db, &patch).unwrap();
        assert!(!updated.sound_enabled);
        assert_eq!(updated.review_depth, 22);
        // Unchanged keys preserved.
        assert_eq!(updated.locale, "es");
    }

    #[test]
    fn delete_game_removes_moves() {
        let db = Db::open_in_memory().unwrap();
        let saved = save_game(&db, &sample_game()).unwrap();
        delete_game(&db, saved.id).unwrap();
        assert!(get_game(&db, saved.id).unwrap().is_none());
    }

    #[test]
    fn save_and_load_review_roundtrips_and_marks_game() {
        let db = Db::open_in_memory().unwrap();
        let saved = save_game(&db, &sample_game()).unwrap();
        let input = SaveReviewInput {
            game_id: saved.id,
            engine_version: "Stockfish 16".into(),
            depth: 18,
            multipv: 2,
            player_rating: 1500,
            accuracy_white: Some(91.2),
            accuracy_black: Some(40.0),
            moves: vec![SaveReviewMove {
                ply: 1,
                classification: "best".into(),
                ep_before: 0.55,
                ep_after: 0.55,
                ep_lost: 0.0,
                accuracy: Some(99.0),
                best_move_uci: Some("e2e4".into()),
                best_move_san: Some("e4".into()),
                eval_before_cp: Some(25),
                eval_before_mate: None,
                eval_after_cp: Some(25),
                eval_after_mate: None,
                pv: vec!["e2e4".into(), "e7e5".into()],
            }],
        };
        let review = save_review(&db, &input).unwrap();
        assert_eq!(review.moves.len(), 1);
        // Move context was joined in from game_moves (color + SAN + FEN).
        assert_eq!(review.moves[0].color, "white");
        assert_eq!(review.moves[0].san, "e4");
        assert_eq!(review.moves[0].pv, vec!["e2e4", "e7e5"]);

        // Game is now flagged reviewed with the persisted accuracies.
        let g = get_game(&db, saved.id).unwrap().unwrap();
        assert!(g.reviewed);
        assert_eq!(g.accuracy_white, Some(91.2));

        // It appears in the global list, newest run per game.
        let all = list_reviews(&db).unwrap();
        assert_eq!(all.len(), 1);
        assert_eq!(all[0].game_id, saved.id);
    }

    fn sample_draft() -> ExerciseDraft {
        ExerciseDraft {
            source_game_id: None,
            source_ply: Some(7),
            fen: "6k1/5ppp/8/8/8/8/8/R6K w - - 0 1".into(),
            side_to_move: "w".into(),
            best_move_uci: "a1a8".into(),
            solution: vec!["a1a8".into()],
            theme: "mate".into(),
            difficulty: 1400,
        }
    }

    #[test]
    fn exercises_save_dedupe_and_schedule() {
        let db = Db::open_in_memory().unwrap();
        // Saving the same position twice inserts it once.
        assert_eq!(save_exercises(&db, &[sample_draft()]).unwrap(), 1);
        assert_eq!(save_exercises(&db, &[sample_draft()]).unwrap(), 0);

        let list = list_exercises(&db).unwrap();
        assert_eq!(list.len(), 1);
        let ex = &list[0];
        assert_eq!(ex.solution, vec!["a1a8"]);
        assert!(ex.due_at.is_none()); // new card
        assert_eq!(ex.reps, 0);

        // Favorite toggles.
        set_exercise_favorite(&db, ex.id, true).unwrap();
        assert!(list_exercises(&db).unwrap()[0].favorite);

        // Recording an attempt applies the schedule.
        let updated = record_attempt(
            &db,
            &RecordAttemptInput {
                exercise_id: ex.id,
                solved: true,
                move_uci: Some("a1a8".into()),
                time_ms: Some(4200),
                hints_used: 0,
                ease: 2.5,
                interval_days: 1,
                reps: 1,
                due_at: Some("2026-01-02T00:00:00Z".into()),
            },
        )
        .unwrap();
        assert_eq!(updated.reps, 1);
        assert_eq!(updated.interval_days, 1);
        assert_eq!(updated.due_at.as_deref(), Some("2026-01-02T00:00:00Z"));
    }
}
