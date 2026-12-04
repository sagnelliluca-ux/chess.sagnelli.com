//! Integration tests that drive a real Stockfish binary over UCI.
//!
//! They locate Stockfish through the same controlled paths the app uses; if it
//! is not installed the tests print a skip notice and pass, so CI without the
//! engine is not blocked. On this project's Linux container Stockfish lives at
//! `/usr/games/stockfish` (installed via apt for local testing).

use chess_sagnelli_lib::engine::{AnalyzeRequest, ControllerConfig, EngineManager, PlayRequest};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;

const STARTPOS: &str = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

/// Try to build a manager; `None` (with a skip notice) if Stockfish is absent.
fn manager_or_skip(test: &str) -> Option<EngineManager> {
    match EngineManager::discover(None) {
        Ok(m) => Some(m),
        Err(e) => {
            eprintln!("SKIP {test}: Stockfish not available ({e})");
            None
        }
    }
}

#[tokio::test]
async fn handshake_reports_identity_and_elo_range() {
    let Some(mgr) = manager_or_skip("handshake_reports_identity_and_elo_range") else {
        return;
    };
    let info = mgr.info().await.expect("handshake");
    assert!(
        info.name.to_lowercase().contains("stockfish"),
        "engine name was {:?}",
        info.name
    );
    assert!(
        info.supports_limit_strength,
        "Stockfish should announce UCI_LimitStrength"
    );
    let (min, max) = (
        info.uci_elo_min.expect("UCI_Elo min"),
        info.uci_elo_max.expect("UCI_Elo max"),
    );
    assert!(min < max, "elo range {min}..{max} should be non-empty");
    assert!(
        min >= 500 && max <= 4000,
        "elo range {min}..{max} out of sanity bounds"
    );
    assert!(
        info.sha256.as_ref().map(|s| s.len()) == Some(64),
        "sha256 should be a 64-char hex digest"
    );
    mgr.shutdown().await;
}

#[tokio::test]
async fn native_elo_move_is_produced() {
    let Some(mgr) = manager_or_skip("native_elo_move_is_produced") else {
        return;
    };
    let resp = mgr
        .play(PlayRequest {
            fen: STARTPOS.into(),
            movetime_ms: Some(300),
            depth: None,
            nodes: None,
            use_native_limit: true,
            uci_elo: Some(1500),
            controller: None,
        })
        .await
        .expect("native play");
    assert_eq!(resp.mode, "native");
    let mv = resp.best_move.expect("a best move");
    assert!(mv.len() >= 4, "uci move {mv:?} looks malformed");
    mgr.shutdown().await;
}

#[tokio::test]
async fn custom_controller_move_is_produced() {
    let Some(mgr) = manager_or_skip("custom_controller_move_is_produced") else {
        return;
    };
    let resp = mgr
        .play(PlayRequest {
            fen: STARTPOS.into(),
            movetime_ms: None,
            depth: Some(8),
            nodes: None,
            use_native_limit: false,
            uci_elo: None,
            controller: Some(ControllerConfig {
                temperature: 0.6,
                max_ep_loss: 0.12,
                candidates: 4,
                seed: 7,
            }),
        })
        .await
        .expect("controller play");
    assert_eq!(resp.mode, "controller");
    assert!(resp.best_move.is_some(), "controller must pick a candidate");
    assert!(!resp.lines.is_empty(), "MultiPV lines should be present");
    mgr.shutdown().await;
}

#[tokio::test]
async fn controller_is_reproducible_for_a_seed() {
    // The play engine is single-threaded, so a cold-TT, fixed-depth search is
    // deterministic. We use a fresh engine for each run (as when replaying a
    // game from the start) so no warm transposition table leaks between them.
    let make = || PlayRequest {
        fen: STARTPOS.into(),
        movetime_ms: None,
        depth: Some(10),
        nodes: None,
        use_native_limit: false,
        uci_elo: None,
        controller: Some(ControllerConfig {
            temperature: 0.6,
            max_ep_loss: 0.3,
            candidates: 5,
            seed: 123456,
        }),
    };

    let Some(mgr_a) = manager_or_skip("controller_is_reproducible_for_a_seed") else {
        return;
    };
    let a = mgr_a.play(make()).await.expect("play a");
    mgr_a.shutdown().await;

    let mgr_b = EngineManager::discover(None).expect("engine b");
    let b = mgr_b.play(make()).await.expect("play b");
    mgr_b.shutdown().await;

    assert_eq!(
        a.best_move, b.best_move,
        "same fen + seed + depth on a cold engine must pick the same candidate"
    );
}

#[tokio::test]
async fn analysis_streams_info_and_returns_lines() {
    let Some(mgr) = manager_or_skip("analysis_streams_info_and_returns_lines") else {
        return;
    };
    let count = Arc::new(AtomicUsize::new(0));
    let c = count.clone();
    let resp = mgr
        .analyze(
            AnalyzeRequest {
                fen: STARTPOS.into(),
                multipv: Some(3),
                movetime_ms: Some(400),
                depth: None,
                nodes: None,
            },
            move |_info| {
                c.fetch_add(1, Ordering::Relaxed);
            },
        )
        .await
        .expect("analyze");
    assert!(
        resp.best_move.is_some(),
        "analysis should return a best move"
    );
    assert!(!resp.lines.is_empty(), "analysis should return pv lines");
    assert!(
        count.load(Ordering::Relaxed) > 0,
        "analysis should stream at least one info line"
    );
    mgr.shutdown().await;
}
