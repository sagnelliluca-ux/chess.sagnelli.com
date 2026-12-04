//! Owns the two Stockfish processes (play + analysis) and routes requests.
//!
//! Each engine is spawned lazily and reused. The play engine is strength-limited
//! per request (native `UCI_Elo` or the custom controller); the analysis engine
//! always runs at full strength. The two never share a process, so analysis
//! streaming and a bot move can proceed independently.

use super::locate::{find_stockfish, sha256_file};
use super::process::{EngineInfo, EngineProcess, GoLimits};
use super::strength::{select_candidate, ControllerParams};
use super::{AnalyzeRequest, AnalyzeResponse, PlayRequest, PlayResponse};
use crate::error::{AppError, AppResult};
use crate::uci::{InfoLine, PvLine};
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::sync::Mutex;

/// CPU/RAM budget applied to every spawned engine.
#[derive(Debug, Clone)]
pub struct EngineBudget {
    pub threads: i64,
    pub hash_mb: i64,
}

impl Default for EngineBudget {
    fn default() -> Self {
        let cpus = std::thread::available_parallelism()
            .map(|n| n.get() as i64)
            .unwrap_or(2);
        EngineBudget {
            threads: (cpus - 1).max(1),
            hash_mb: 128,
        }
    }
}

pub struct EngineManager {
    path: PathBuf,
    sha256: String,
    budget: Mutex<EngineBudget>,
    play: Mutex<Option<Arc<EngineProcess>>>,
    analysis: Mutex<Option<Arc<EngineProcess>>>,
}

impl EngineManager {
    /// Locate Stockfish (bundled resource dir first, then system) and hash it.
    /// Does not spawn anything yet.
    pub fn discover(resource_dir: Option<PathBuf>) -> AppResult<Self> {
        let path = find_stockfish(resource_dir.as_deref())?;
        let sha256 = sha256_file(&path)?;
        tracing::info!(
            "engine located at {} (sha256 {})",
            path.display(),
            &sha256[..16]
        );
        Ok(EngineManager {
            path,
            sha256,
            budget: Mutex::new(EngineBudget::default()),
            play: Mutex::new(None),
            analysis: Mutex::new(None),
        })
    }

    pub async fn set_budget(&self, budget: EngineBudget) {
        *self.budget.lock().await = budget;
    }

    /// Spawn a fresh engine with the given resource options.
    async fn spawn_configured(&self, threads: i64, hash_mb: i64) -> AppResult<Arc<EngineProcess>> {
        let engine =
            EngineProcess::spawn(&self.path.to_string_lossy(), Some(self.sha256.clone())).await?;
        engine.set_option("Threads", &threads.to_string()).await?;
        engine.set_option("Hash", &hash_mb.to_string()).await?;
        if engine.info.supports_wdl {
            engine.set_option("UCI_ShowWDL", "true").await?;
        }
        engine.is_ready().await?;
        engine.new_game().await?;
        Ok(Arc::new(engine))
    }

    /// Get (spawning if needed) the play engine.
    ///
    /// The play engine runs **single-threaded** on purpose: lazy SMP is not
    /// reproducible, and the custom strength controller guarantees that a given
    /// `(position sequence, seed)` yields the same moves. Single-threaded,
    /// fixed-depth/nodes search is deterministic.
    async fn play_engine(&self) -> AppResult<Arc<EngineProcess>> {
        let mut slot = self.play.lock().await;
        let alive = match slot.as_ref() {
            Some(e) => e.is_alive().await,
            None => false,
        };
        if !alive {
            *slot = Some(self.spawn_configured(1, 64).await?);
        }
        Ok(slot.as_ref().unwrap().clone())
    }

    /// Get (spawning if needed) the analysis engine, at the full resource budget.
    async fn analysis_engine(&self) -> AppResult<Arc<EngineProcess>> {
        let mut slot = self.analysis.lock().await;
        let alive = match slot.as_ref() {
            Some(e) => e.is_alive().await,
            None => false,
        };
        if !alive {
            let budget = self.budget.lock().await.clone();
            *slot = Some(
                self.spawn_configured(budget.threads, budget.hash_mb)
                    .await?,
            );
        }
        Ok(slot.as_ref().unwrap().clone())
    }

    /// The located engine's handshake info (UCI_Elo range, options, etc.).
    /// Spawns the play engine if it is not already running.
    pub async fn info(&self) -> AppResult<EngineInfo> {
        Ok(self.play_engine().await?.info.clone())
    }

    /// Compute a bot move.
    pub async fn play(&self, req: PlayRequest) -> AppResult<PlayResponse> {
        let engine = self.play_engine().await?;
        let start = Instant::now();

        let controller_mode = !req.use_native_limit;
        let multipv = if controller_mode {
            req.controller
                .as_ref()
                .map(|c| c.candidates.clamp(1, 8))
                .unwrap_or(4) as i64
        } else {
            1
        };

        if controller_mode {
            engine.set_option("UCI_LimitStrength", "false").await?;
        } else {
            let elo = req
                .uci_elo
                .ok_or_else(|| AppError::Invalid("native limit requested without uciElo".into()))?;
            let elo = clamp_native(&engine.info, elo);
            engine.set_option("UCI_LimitStrength", "true").await?;
            engine.set_option("UCI_Elo", &elo.to_string()).await?;
        }
        engine.set_option("MultiPV", &multipv.to_string()).await?;
        engine.is_ready().await?;
        engine.set_position(&req.fen).await?;

        let limits = GoLimits {
            depth: req.depth,
            movetime_ms: req.movetime_ms,
            nodes: req.nodes,
            multipv: Some(multipv),
        };
        let deadline = deadline_for(&limits, Duration::from_secs(15));
        let outcome = engine
            .search(&limits, deadline, |_info: &InfoLine| {})
            .await?;

        let (best_move, mode) = if controller_mode {
            let cfg = req.controller.as_ref().ok_or_else(|| {
                AppError::Invalid("controller mode requested without parameters".into())
            })?;
            let params: ControllerParams = cfg.into();
            let picked = select_candidate(&outcome.lines, &params).or(outcome.best.clone());
            (picked, "controller".to_string())
        } else {
            (outcome.best.clone(), "native".to_string())
        };

        let (score_cp, mate_in) = score_of(&outcome.lines, best_move.as_deref());
        Ok(PlayResponse {
            best_move,
            ponder: outcome.ponder,
            mode,
            score_cp,
            mate_in,
            lines: outcome.lines,
            elapsed_ms: start.elapsed().as_millis() as u64,
        })
    }

    /// Analyze a position at full strength, streaming info lines to `on_info`.
    pub async fn analyze<F: FnMut(&InfoLine)>(
        &self,
        req: AnalyzeRequest,
        on_info: F,
    ) -> AppResult<AnalyzeResponse> {
        let engine = self.analysis_engine().await?;
        let start = Instant::now();
        let multipv = req.multipv.unwrap_or(1).clamp(1, 8);

        engine.set_option("UCI_LimitStrength", "false").await?;
        engine.set_option("MultiPV", &multipv.to_string()).await?;
        engine.is_ready().await?;
        engine.set_position(&req.fen).await?;

        let limits = GoLimits {
            depth: req.depth,
            movetime_ms: req.movetime_ms,
            nodes: req.nodes,
            multipv: Some(multipv),
        };
        let deadline = deadline_for(&limits, Duration::from_secs(60));
        let outcome = engine.search(&limits, deadline, on_info).await?;
        Ok(AnalyzeResponse {
            best_move: outcome.best,
            ponder: outcome.ponder,
            lines: outcome.lines,
            elapsed_ms: start.elapsed().as_millis() as u64,
        })
    }

    /// Ask the play engine to stop its current search.
    pub async fn stop_play(&self) -> AppResult<()> {
        if let Some(e) = self.play.lock().await.as_ref() {
            e.stop().await?;
        }
        Ok(())
    }

    /// Ask the analysis engine to stop its current search.
    pub async fn stop_analysis(&self) -> AppResult<()> {
        if let Some(e) = self.analysis.lock().await.as_ref() {
            e.stop().await?;
        }
        Ok(())
    }

    /// Quit both engines cleanly (called on app exit).
    pub async fn shutdown(&self) {
        if let Some(e) = self.play.lock().await.take() {
            let _ = e.quit().await;
        }
        if let Some(e) = self.analysis.lock().await.take() {
            let _ = e.quit().await;
        }
    }
}

/// Clamp a requested ELO to the engine's announced native range.
fn clamp_native(info: &EngineInfo, elo: i64) -> i64 {
    let min = info.uci_elo_min.unwrap_or(1320);
    let max = info.uci_elo_max.unwrap_or(3190);
    elo.clamp(min, max)
}

/// Overall search deadline: movetime + margin, else a generous default.
fn deadline_for(limits: &GoLimits, default: Duration) -> Duration {
    if let Some(mt) = limits.movetime_ms {
        Duration::from_millis(mt.max(0) as u64) + Duration::from_secs(5)
    } else {
        default
    }
}

/// Find the eval reported for the chosen move (or fall back to line 1).
fn score_of(lines: &[PvLine], mv: Option<&str>) -> (Option<i64>, Option<i64>) {
    if let Some(mv) = mv {
        if let Some(line) = lines
            .iter()
            .find(|l| l.pv.first().map(|s| s.as_str()) == Some(mv))
        {
            return (line.score_cp, line.mate_in);
        }
    }
    match lines.first() {
        Some(l) => (l.score_cp, l.mate_in),
        None => (None, None),
    }
}
