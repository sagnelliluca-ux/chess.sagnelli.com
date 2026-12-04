//! Chess Sagnelli desktop backend.
//!
//! Responsibilities (per the architecture doc):
//!  - own the SQLite database and its migrations,
//!  - expose typed Tauri commands for profile/settings/games,
//!  - (from milestone 3) manage the Stockfish engine processes over UCI.

pub mod commands;
pub mod database;
pub mod engine;
pub mod error;
pub mod models;
pub mod state;
pub mod uci;

use database::Db;
use state::AppState;
use std::path::PathBuf;
use tauri::Manager;

fn init_logging() {
    use tracing_subscriber::{fmt, EnvFilter};
    let filter = EnvFilter::try_from_env("CHESS_LOG").unwrap_or_else(|_| EnvFilter::new("info"));
    let _ = fmt().with_env_filter(filter).with_target(false).try_init();
}

/// Resolve the database path inside the platform app-data directory.
fn db_path(app: &tauri::App) -> PathBuf {
    let dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir().join("chess-sagnelli"));
    dir.join("chess-sagnelli.db")
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    init_logging();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let path = db_path(app);
            tracing::info!("opening database at {}", path.display());
            let db = Db::open(&path).map_err(|e| {
                tracing::error!("failed to open database: {e:?}");
                std::io::Error::new(std::io::ErrorKind::Other, format!("{e:?}"))
            })?;
            let resource_dir = app.path().resource_dir().ok();
            app.manage(AppState::new(db, resource_dir));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_profile,
            commands::update_profile,
            commands::get_settings,
            commands::update_settings,
            commands::get_stats,
            commands::list_games,
            commands::get_game,
            commands::save_game,
            commands::delete_game,
            commands::set_favorite,
            commands::rating_history,
            commands::push_rating,
            commands::save_review,
            commands::get_review,
            commands::list_reviews,
            commands::save_exercises,
            commands::list_exercises,
            commands::set_exercise_favorite,
            commands::record_attempt,
            commands::engine_init,
            commands::engine_play,
            commands::engine_analyze,
            commands::engine_stop_play,
            commands::engine_stop_analysis,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Chess Sagnelli")
        .run(|app, event| {
            if let tauri::RunEvent::ExitRequested { .. } = event {
                // Best-effort clean shutdown of engine child processes.
                let state = app.state::<AppState>();
                tauri::async_runtime::block_on(state.shutdown_engine());
            }
        });
}
