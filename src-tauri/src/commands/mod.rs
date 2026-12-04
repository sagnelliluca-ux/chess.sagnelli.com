//! Tauri command surface. Each command has typed input/output and returns the
//! structured `AppError` on failure. Commands are thin: they validate and
//! delegate to the repository / engine layers.

mod engine;
pub use engine::*;

use crate::database::repo;
use crate::error::{AppError, AppResult};
use crate::models::*;
use crate::state::AppState;
use serde_json::Value;
use tauri::State;

#[tauri::command]
pub fn get_profile(state: State<AppState>) -> AppResult<UserProfile> {
    repo::get_profile(&state.db)
}

#[tauri::command]
pub fn update_profile(state: State<AppState>, patch: Value) -> AppResult<UserProfile> {
    repo::update_profile(&state.db, &patch)
}

#[tauri::command]
pub fn get_settings(state: State<AppState>) -> AppResult<AppSettings> {
    repo::get_settings(&state.db)
}

#[tauri::command]
pub fn update_settings(state: State<AppState>, patch: Value) -> AppResult<AppSettings> {
    repo::update_settings(&state.db, &patch)
}

#[tauri::command]
pub fn get_stats(state: State<AppState>) -> AppResult<ProfileStats> {
    repo::get_stats(&state.db)
}

#[tauri::command]
pub fn list_games(state: State<AppState>) -> AppResult<Vec<GameSummary>> {
    repo::list_games(&state.db)
}

#[tauri::command]
pub fn get_game(state: State<AppState>, id: i64) -> AppResult<Option<GameRecord>> {
    repo::get_game(&state.db, id)
}

#[tauri::command]
pub fn save_game(state: State<AppState>, game: GameRecord) -> AppResult<GameRecord> {
    if game.white_name.trim().is_empty() || game.black_name.trim().is_empty() {
        return Err(AppError::Invalid("player names must not be empty".into()));
    }
    repo::save_game(&state.db, &game)
}

#[tauri::command]
pub fn delete_game(state: State<AppState>, id: i64) -> AppResult<()> {
    repo::delete_game(&state.db, id)
}

#[tauri::command]
pub fn set_favorite(state: State<AppState>, id: i64, favorite: bool) -> AppResult<()> {
    repo::set_favorite(&state.db, id, favorite)
}

#[tauri::command]
pub fn rating_history(state: State<AppState>) -> AppResult<Vec<RatingHistoryPoint>> {
    repo::rating_history(&state.db)
}

#[tauri::command]
pub fn push_rating(state: State<AppState>, point: RatingHistoryPoint) -> AppResult<()> {
    repo::push_rating(&state.db, &point)
}

#[tauri::command]
pub fn save_review(state: State<AppState>, review: SaveReviewInput) -> AppResult<StoredReview> {
    repo::save_review(&state.db, &review)
}

#[tauri::command]
pub fn get_review(state: State<AppState>, game_id: i64) -> AppResult<Option<StoredReview>> {
    repo::get_review(&state.db, game_id)
}

#[tauri::command]
pub fn list_reviews(state: State<AppState>) -> AppResult<Vec<StoredReview>> {
    repo::list_reviews(&state.db)
}

#[tauri::command]
pub fn save_exercises(state: State<AppState>, drafts: Vec<ExerciseDraft>) -> AppResult<i64> {
    repo::save_exercises(&state.db, &drafts)
}

#[tauri::command]
pub fn list_exercises(state: State<AppState>) -> AppResult<Vec<TrainingExercise>> {
    repo::list_exercises(&state.db)
}

#[tauri::command]
pub fn set_exercise_favorite(state: State<AppState>, id: i64, favorite: bool) -> AppResult<()> {
    repo::set_exercise_favorite(&state.db, id, favorite)
}

#[tauri::command]
pub fn record_attempt(
    state: State<AppState>,
    attempt: RecordAttemptInput,
) -> AppResult<TrainingExercise> {
    repo::record_attempt(&state.db, &attempt)
}
