//! Stockfish engine integration: locating the binary, a single async UCI
//! process, the custom sub-native strength controller, and the manager that
//! owns two separate engines (play + analysis).

pub mod locate;
pub mod manager;
pub mod process;
pub mod strength;

pub use manager::{EngineBudget, EngineManager};
pub use process::EngineInfo;

use crate::uci::PvLine;
use serde::{Deserialize, Serialize};

/// Request to compute a bot move with the `play` engine.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlayRequest {
    pub fen: String,
    pub movetime_ms: Option<i64>,
    pub depth: Option<i64>,
    pub nodes: Option<i64>,
    /// When true and the target ELO is within the native range, use
    /// `UCI_LimitStrength`/`UCI_Elo`. When false, use the custom controller.
    pub use_native_limit: bool,
    /// Native ELO to request (already clamped to the engine range frontend-side,
    /// re-clamped here defensively).
    pub uci_elo: Option<i64>,
    /// Custom-controller parameters (required when `use_native_limit` is false).
    pub controller: Option<ControllerConfig>,
}

/// Serde mirror of [`strength::ControllerParams`].
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ControllerConfig {
    pub temperature: f64,
    pub max_ep_loss: f64,
    pub candidates: u32,
    pub seed: u64,
}

impl From<&ControllerConfig> for strength::ControllerParams {
    fn from(c: &ControllerConfig) -> Self {
        strength::ControllerParams {
            temperature: c.temperature,
            max_ep_loss: c.max_ep_loss,
            candidates: c.candidates.clamp(1, 8),
            seed: c.seed,
        }
    }
}

/// Result of a bot move.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlayResponse {
    pub best_move: Option<String>,
    pub ponder: Option<String>,
    /// "native" (UCI_Elo), "controller" (custom sub-native) or "max".
    pub mode: String,
    pub score_cp: Option<i64>,
    pub mate_in: Option<i64>,
    pub lines: Vec<PvLine>,
    pub elapsed_ms: u64,
}

/// Request to analyze a position with the `analysis` engine at full strength.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalyzeRequest {
    pub fen: String,
    pub multipv: Option<i64>,
    pub movetime_ms: Option<i64>,
    pub depth: Option<i64>,
    pub nodes: Option<i64>,
}

/// Result of an analysis search.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalyzeResponse {
    pub best_move: Option<String>,
    pub ponder: Option<String>,
    pub lines: Vec<PvLine>,
    pub elapsed_ms: u64,
}
