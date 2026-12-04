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
        .query_map([], |r| summary_from_row(r))?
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
}
