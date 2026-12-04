//! Engine-facing Tauri commands. Thin async wrappers over the `EngineManager`.
//!
//! Analysis streams `info` lines to the frontend via the `analysis://info`
//! event; the final result is also returned from the command.

use crate::engine::{AnalyzeRequest, AnalyzeResponse, EngineInfo, PlayRequest, PlayResponse};
use crate::error::AppResult;
use crate::state::AppState;
use crate::uci::PvLine;
use tauri::{AppHandle, Emitter, State};

/// Locate + handshake the engine and return its info (incl. the real UCI_Elo
/// range read from the handshake — never hard-coded on the frontend).
#[tauri::command]
pub async fn engine_init(state: State<'_, AppState>) -> AppResult<EngineInfo> {
    let mgr = state.engine().await?;
    mgr.info().await
}

/// Compute a bot move (native UCI_Elo or the custom sub-native controller).
#[tauri::command]
pub async fn engine_play(
    state: State<'_, AppState>,
    request: PlayRequest,
) -> AppResult<PlayResponse> {
    let mgr = state.engine().await?;
    mgr.play(request).await
}

/// Analyze a position at full strength, streaming progress to `analysis://info`.
#[tauri::command]
pub async fn engine_analyze(
    app: AppHandle,
    state: State<'_, AppState>,
    request: AnalyzeRequest,
) -> AppResult<AnalyzeResponse> {
    let mgr = state.engine().await?;
    mgr.analyze(request, |info| {
        let payload = PvLine::from_info(info);
        let _ = app.emit("analysis://info", payload);
    })
    .await
}

/// Stop the play engine's current search.
#[tauri::command]
pub async fn engine_stop_play(state: State<'_, AppState>) -> AppResult<()> {
    let mgr = state.engine().await?;
    mgr.stop_play().await
}

/// Stop the analysis engine's current search.
#[tauri::command]
pub async fn engine_stop_analysis(state: State<'_, AppState>) -> AppResult<()> {
    let mgr = state.engine().await?;
    mgr.stop_analysis().await
}
