//! Serde data contracts shared with the TypeScript frontend.
//! All structs use camelCase to match the `src/types` definitions exactly.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserProfile {
    pub id: i64,
    pub name: String,
    pub avatar: Option<String>,
    pub rating: f64,
    pub rating_deviation: f64,
    pub rating_volatility: f64,
    pub estimated_rating: i64,
    pub created_at: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProfileStats {
    pub games_played: i64,
    pub wins: i64,
    pub losses: i64,
    pub draws: i64,
    pub current_streak: i64,
    pub best_streak: i64,
    pub average_accuracy: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub theme: String,
    pub locale: String,
    pub board_theme: String,
    pub piece_set: String,
    pub show_coordinates: bool,
    pub show_legal_moves: bool,
    pub show_last_move: bool,
    pub animation_ms: i64,
    pub sound_enabled: bool,
    pub auto_flip: bool,
    pub confirm_resign: bool,
    pub analysis_threads: i64,
    pub analysis_hash_mb: i64,
    pub play_threads: i64,
    pub play_hash_mb: i64,
    pub review_depth: i64,
    pub review_multi_pv: i64,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme: "dark".into(),
            locale: "es".into(),
            board_theme: "emerald".into(),
            piece_set: "sagnelli".into(),
            show_coordinates: true,
            show_legal_moves: true,
            show_last_move: true,
            animation_ms: 180,
            sound_enabled: true,
            auto_flip: false,
            confirm_resign: true,
            analysis_threads: 2,
            analysis_hash_mb: 256,
            play_threads: 1,
            play_hash_mb: 64,
            review_depth: 18,
            review_multi_pv: 3,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TimeControl {
    pub base_seconds: i64,
    pub increment_seconds: i64,
    pub preset: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BotConfig {
    pub target_elo: i64,
    pub estimated_elo: Option<i64>,
    pub style: String,
    pub name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MoveRecord {
    pub ply: i64,
    pub san: String,
    pub uci: String,
    pub fen_before: String,
    pub fen_after: String,
    pub color: String,
    pub clock_ms: Option<i64>,
    pub time_spent_ms: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GameRecord {
    #[serde(default)]
    pub id: i64,
    pub created_at: String,
    pub updated_at: String,
    pub white_name: String,
    pub black_name: String,
    pub human_color: Option<String>,
    pub result: String,
    pub termination: String,
    pub time_control: TimeControl,
    pub bot: Option<BotConfig>,
    pub start_fen: String,
    pub pgn: String,
    pub moves: Vec<MoveRecord>,
    pub eco_code: Option<String>,
    pub opening_name: Option<String>,
    pub favorite: bool,
    pub reviewed: bool,
    #[serde(default)]
    pub accuracy_white: Option<f64>,
    #[serde(default)]
    pub accuracy_black: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GameSummary {
    pub id: i64,
    pub created_at: String,
    pub white_name: String,
    pub black_name: String,
    pub result: String,
    pub termination: String,
    pub human_color: Option<String>,
    pub bot_elo: Option<i64>,
    pub time_preset: String,
    pub opening_name: Option<String>,
    pub move_count: i64,
    pub favorite: bool,
    pub reviewed: bool,
    pub accuracy_white: Option<f64>,
    pub accuracy_black: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RatingHistoryPoint {
    pub at: String,
    pub rating: f64,
    pub rating_deviation: f64,
}

/// One analyzed move of a persisted Game Review, enriched with the game-move
/// context (color / SAN / FEN) by joining `game_moves` on ply.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredReviewMove {
    pub ply: i64,
    pub color: String,
    pub san: String,
    pub uci: String,
    pub fen_before: String,
    pub classification: String,
    pub ep_lost: f64,
    pub accuracy: Option<f64>,
    pub best_move_uci: Option<String>,
    pub best_move_san: Option<String>,
    pub eval_before_cp: Option<i64>,
    pub eval_before_mate: Option<i64>,
    pub pv: Vec<String>,
}

/// A persisted Game Review run (one `analysis_runs` row + its `move_analyses`).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredReview {
    pub game_id: i64,
    pub engine_version: String,
    pub depth: i64,
    pub multipv: i64,
    pub player_rating: i64,
    pub created_at: String,
    pub moves: Vec<StoredReviewMove>,
}

/// Input payload to persist a review (accuracies are applied to the game row).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveReviewInput {
    pub game_id: i64,
    pub engine_version: String,
    pub depth: i64,
    pub multipv: i64,
    pub player_rating: i64,
    pub accuracy_white: Option<f64>,
    pub accuracy_black: Option<f64>,
    pub moves: Vec<SaveReviewMove>,
}

// ---------- Training ----------

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrainingExercise {
    pub id: i64,
    pub created_at: String,
    pub source_game_id: Option<i64>,
    pub source_ply: Option<i64>,
    pub fen: String,
    pub side_to_move: String,
    pub best_move_uci: String,
    pub solution: Vec<String>,
    pub theme: String,
    pub difficulty: i64,
    pub favorite: bool,
    pub due_at: Option<String>,
    pub ease: f64,
    pub interval_days: i64,
    pub reps: i64,
}

/// A freshly generated exercise to persist (no id / scheduling yet).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExerciseDraft {
    pub source_game_id: Option<i64>,
    pub source_ply: Option<i64>,
    pub fen: String,
    pub side_to_move: String,
    pub best_move_uci: String,
    pub solution: Vec<String>,
    pub theme: String,
    pub difficulty: i64,
}

/// Records one attempt and the resulting SRS schedule (computed client-side).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecordAttemptInput {
    pub exercise_id: i64,
    pub solved: bool,
    pub move_uci: Option<String>,
    pub time_ms: Option<i64>,
    pub hints_used: i64,
    pub ease: f64,
    pub interval_days: i64,
    pub reps: i64,
    pub due_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveReviewMove {
    pub ply: i64,
    pub classification: String,
    pub ep_before: f64,
    pub ep_after: f64,
    pub ep_lost: f64,
    pub accuracy: Option<f64>,
    pub best_move_uci: Option<String>,
    pub best_move_san: Option<String>,
    pub eval_before_cp: Option<i64>,
    pub eval_before_mate: Option<i64>,
    pub eval_after_cp: Option<i64>,
    pub eval_after_mate: Option<i64>,
    pub pv: Vec<String>,
}
