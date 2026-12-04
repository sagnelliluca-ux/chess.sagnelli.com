//! Offline ELO calibration harness.
//!
//! Plays automated games between a *target* configuration (the custom
//! sub-native strength controller at a chosen ELO) and one or more *anchor*
//! configurations (native `UCI_Elo`), then estimates the target's effective
//! rating with a rough 95% confidence interval and writes it to the
//! `elo_calibrations` table.
//!
//! Rules (legality + termination) come from the `shakmaty` crate, used only
//! here in this offline binary; the application's rules remain in chess.js.
//!
//! Usage:
//!   cargo run --bin calibrate -- [--target 1000] [--anchors 1400,1600]
//!       [--games 2] [--max-plies 120] [--movetime 150] [--db PATH]
//!
//! Defaults are intentionally small so the harness is quick to smoke-test; a
//! statistically meaningful calibration needs many games and is a long run.

use chess_sagnelli_lib::database::now_iso;
use chess_sagnelli_lib::engine::locate::{find_stockfish, sha256_file};
use chess_sagnelli_lib::engine::process::{EngineProcess, GoLimits};
use chess_sagnelli_lib::engine::strength::{select_candidate, ControllerParams};
use rusqlite::Connection;
use shakmaty::fen::Fen;
use shakmaty::uci::UciMove;
use shakmaty::{CastlingMode, Chess, EnPassantMode, Outcome, Position};
use std::time::Duration;

/// A player configuration for one game.
#[derive(Clone)]
enum Config {
    /// Native engine weakening.
    Native { elo: i64 },
    /// Custom sub-native controller.
    Controller { params: ControllerParams, depth: i64 },
}

/// Varied opening positions so games are not all identical.
const OPENINGS: &[&str] = &[
    "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", // start
    "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", // 1.e4 e5
    "rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 2", // 1.d4 d5
    "rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", // 1.e4 c5
    "rnbqkbnr/pppppppp/8/8/2P5/8/PP1PPPPP/RNBQKBNR b KQkq - 0 1", // 1.c4
    "rnbqkbnr/ppp1pppp/8/3p4/8/5N2/PPPPPPPP/RNBQKB1R w KQkq - 0 2", // 1.Nf3 d5
];

struct Args {
    target: i64,
    anchors: Vec<i64>,
    games: usize,
    max_plies: usize,
    movetime: i64,
    db: Option<String>,
}

fn parse_args() -> Args {
    let mut a = Args {
        target: 1000,
        anchors: vec![1400, 1600],
        games: 2,
        max_plies: 120,
        movetime: 150,
        db: None,
    };
    let argv: Vec<String> = std::env::args().collect();
    let mut i = 1;
    while i < argv.len() {
        let key = argv[i].as_str();
        let val = argv.get(i + 1).cloned();
        match key {
            "--target" => {
                if let Some(v) = val.and_then(|v| v.parse().ok()) {
                    a.target = v;
                }
                i += 2;
            }
            "--anchors" => {
                if let Some(v) = val {
                    a.anchors = v.split(',').filter_map(|s| s.trim().parse().ok()).collect();
                }
                i += 2;
            }
            "--games" => {
                if let Some(v) = val.and_then(|v| v.parse().ok()) {
                    a.games = v;
                }
                i += 2;
            }
            "--max-plies" => {
                if let Some(v) = val.and_then(|v| v.parse().ok()) {
                    a.max_plies = v;
                }
                i += 2;
            }
            "--movetime" => {
                if let Some(v) = val.and_then(|v| v.parse().ok()) {
                    a.movetime = v;
                }
                i += 2;
            }
            "--db" => {
                a.db = val;
                i += 2;
            }
            _ => i += 1,
        }
    }
    a
}

/// Controller params for a sub-native target ELO (mirrors the frontend mapping).
fn controller_for(target: i64, floor: i64, seed: u64) -> (ControllerParams, i64) {
    let t = (((floor - target) as f64) / ((floor - 100) as f64)).clamp(0.0, 1.0);
    let temperature = 0.15 + t * 1.2;
    let max_ep_loss = 0.02 + t * 0.22;
    let depth = if target < 500 {
        4
    } else if target < 900 {
        6
    } else {
        8
    };
    (
        ControllerParams {
            temperature,
            max_ep_loss,
            candidates: 6,
            seed,
        },
        depth,
    )
}

async fn configure(engine: &EngineProcess, cfg: &Config) -> anyhow::Result<()> {
    match cfg {
        Config::Native { elo } => {
            engine.set_option("UCI_LimitStrength", "true").await?;
            engine.set_option("UCI_Elo", &elo.to_string()).await?;
            engine.set_option("MultiPV", "1").await?;
        }
        Config::Controller { params, .. } => {
            engine.set_option("UCI_LimitStrength", "false").await?;
            engine
                .set_option("MultiPV", &params.candidates.to_string())
                .await?;
        }
    }
    engine.set_option("Threads", "1").await?;
    engine.is_ready().await?;
    engine.new_game().await?;
    Ok(())
}

/// Ask `engine` for a move in `fen` under `cfg`. Returns a UCI move string.
async fn pick_move(
    engine: &EngineProcess,
    cfg: &Config,
    fen: &str,
    movetime: i64,
    ply_seed: u64,
) -> anyhow::Result<Option<String>> {
    engine.set_position(fen).await?;
    let (limits, deadline) = match cfg {
        Config::Native { .. } => (
            GoLimits {
                movetime_ms: Some(movetime),
                multipv: Some(1),
                ..Default::default()
            },
            Duration::from_millis((movetime as u64) + 5_000),
        ),
        Config::Controller { params, depth } => (
            GoLimits {
                depth: Some(*depth),
                multipv: Some(params.candidates as i64),
                ..Default::default()
            },
            Duration::from_secs(20),
        ),
    };
    let outcome = engine.search(&limits, deadline, |_| {}).await?;
    let mv = match cfg {
        Config::Native { .. } => outcome.best,
        Config::Controller { params, .. } => {
            let p = ControllerParams {
                seed: ply_seed,
                ..params.clone()
            };
            select_candidate(&outcome.lines, &p).or(outcome.best)
        }
    };
    Ok(mv)
}

/// Play one game. Returns the target's score: 1.0 win, 0.5 draw, 0.0 loss.
/// `target_is_white` says which colour the target controller played.
#[allow(clippy::too_many_arguments)]
async fn play_game(
    white_engine: &EngineProcess,
    black_engine: &EngineProcess,
    white_cfg: &Config,
    black_cfg: &Config,
    target_is_white: bool,
    opening: &str,
    max_plies: usize,
    movetime: i64,
    game_index: u64,
) -> anyhow::Result<f64> {
    configure(white_engine, white_cfg).await?;
    configure(black_engine, black_cfg).await?;

    let fen: Fen = opening.parse()?;
    let mut pos: Chess = fen.into_position(CastlingMode::Standard)?;

    for ply in 0..max_plies {
        if pos.is_game_over() {
            break;
        }
        let white_to_move = pos.turn() == shakmaty::Color::White;
        let (engine, cfg) = if white_to_move {
            (white_engine, white_cfg)
        } else {
            (black_engine, black_cfg)
        };
        let fen_str = Fen::from_position(pos.clone(), EnPassantMode::Legal).to_string();
        let seed = game_index.wrapping_mul(100_000).wrapping_add(ply as u64);
        let Some(mv_str) = pick_move(engine, cfg, &fen_str, movetime, seed).await? else {
            break; // no move (mate/stalemate already handled, but be safe)
        };
        let uci: UciMove = mv_str.parse()?;
        let mv = uci.to_move(&pos)?;
        pos.play_unchecked(&mv);
    }

    // Score from the target's perspective.
    let score = match pos.outcome() {
        Some(Outcome::Decisive { winner }) => {
            let target_won = (winner == shakmaty::Color::White) == target_is_white;
            if target_won {
                1.0
            } else {
                0.0
            }
        }
        // Draw, or unfinished at the ply cap → adjudicate as a draw.
        _ => 0.5,
    };
    Ok(score)
}

fn logistic_elo(anchor: f64, score: f64) -> f64 {
    let s = score.clamp(0.01, 0.99);
    anchor + 400.0 * (s / (1.0 - s)).log10()
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let args = parse_args();

    let path = match find_stockfish(None) {
        Ok(p) => p,
        Err(e) => {
            eprintln!("calibrate: Stockfish not found: {e}");
            std::process::exit(2);
        }
    };
    let sha = sha256_file(&path).ok();
    let version = {
        let e = EngineProcess::spawn(&path.to_string_lossy(), sha.clone()).await?;
        let name = e.info.name.clone();
        let floor = e.info.uci_elo_min.unwrap_or(1320);
        e.quit().await.ok();
        (name, floor)
    };
    let (engine_name, floor) = version;
    println!(
        "calibrate: {engine_name} (floor {floor}); target {}, anchors {:?}, {} games/anchor",
        args.target, args.anchors, args.games
    );

    let white = EngineProcess::spawn(&path.to_string_lossy(), sha.clone()).await?;
    let black = EngineProcess::spawn(&path.to_string_lossy(), sha.clone()).await?;

    let (params, depth) = controller_for(args.target, floor, 1);
    let target_cfg = Config::Controller { params, depth };

    let mut total_points = 0.0f64;
    let mut total_games = 0usize;
    let mut per_anchor: Vec<(i64, f64, usize)> = Vec::new();
    let mut game_index = 0u64;

    for &anchor in &args.anchors {
        let anchor_cfg = Config::Native { elo: anchor };
        let mut anchor_points = 0.0f64;
        for g in 0..args.games {
            let target_is_white = g % 2 == 0;
            let opening = OPENINGS[(game_index as usize) % OPENINGS.len()];
            let (white_cfg, black_cfg) = if target_is_white {
                (&target_cfg, &anchor_cfg)
            } else {
                (&anchor_cfg, &target_cfg)
            };
            let score = play_game(
                &white,
                &black,
                white_cfg,
                black_cfg,
                target_is_white,
                opening,
                args.max_plies,
                args.movetime,
                game_index,
            )
            .await?;
            println!(
                "  game {} vs {anchor} (target {}): {}",
                game_index + 1,
                if target_is_white { "white" } else { "black" },
                score
            );
            anchor_points += score;
            total_points += score;
            total_games += 1;
            game_index += 1;
        }
        per_anchor.push((anchor, anchor_points, args.games));
    }

    white.quit().await.ok();
    black.quit().await.ok();

    if total_games == 0 {
        eprintln!("calibrate: no games played");
        std::process::exit(2);
    }

    // Point estimate: weighted mean of per-anchor logistic estimates.
    let mut est_sum = 0.0;
    let mut est_w = 0.0;
    for (anchor, pts, n) in &per_anchor {
        let s = pts / (*n as f64);
        est_sum += logistic_elo(*anchor as f64, s) * (*n as f64);
        est_w += *n as f64;
    }
    let estimated = est_sum / est_w;
    let overall_score = total_points / total_games as f64;
    // Rough 95% CI via normal approx on the pooled score around the mean anchor.
    let mean_anchor =
        args.anchors.iter().map(|&a| a as f64).sum::<f64>() / args.anchors.len() as f64;
    let se = (overall_score * (1.0 - overall_score) / total_games as f64)
        .sqrt()
        .max(1e-3);
    let ci_low = logistic_elo(mean_anchor, (overall_score - 1.96 * se).clamp(0.01, 0.99));
    let ci_high = logistic_elo(mean_anchor, (overall_score + 1.96 * se).clamp(0.01, 0.99));

    println!(
        "calibrate: target {} → estimated {:.0} ELO (95% CI {:.0}..{:.0}), score {:.2} over {} games",
        args.target, estimated, ci_low, ci_high, overall_score, total_games
    );

    // Persist, unless the sample is too small to be meaningful (still recorded,
    // but the note says so).
    let note = if total_games < 20 {
        format!(
            "muestra pequeña ({total_games} partidas); estimación orientativa, no concluyente"
        )
    } else {
        format!("{total_games} partidas vs anclas {:?}", args.anchors)
    };
    let config_json = serde_json::json!({
        "mode": "controller",
        "targetElo": args.target,
        "anchors": args.anchors,
        "gamesPerAnchor": args.games,
        "maxPlies": args.max_plies,
        "movetimeMs": args.movetime,
        "depth": depth,
    })
    .to_string();

    if let Some(db_path) = args.db.as_ref() {
        // Ensure the schema exists (runs migrations) before inserting. In normal
        // use this points at the app's already-migrated database.
        chess_sagnelli_lib::database::Db::open(std::path::Path::new(db_path))
            .map_err(|e| anyhow::anyhow!("open db: {e:?}"))?;
        let conn = Connection::open(db_path)?;
        conn.execute(
            "INSERT INTO elo_calibrations
              (created_at, target_elo, engine_version, config_json, games_played, score, estimated_elo, ci_low, ci_high, notes)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)",
            rusqlite::params![
                now_iso(),
                args.target,
                engine_name,
                config_json,
                total_games as i64,
                overall_score,
                estimated,
                ci_low,
                ci_high,
                note,
            ],
        )?;
        println!("calibrate: wrote calibration row to {db_path}");
    } else {
        println!("calibrate: no --db given; not persisted. config = {config_json}");
    }

    Ok(())
}
