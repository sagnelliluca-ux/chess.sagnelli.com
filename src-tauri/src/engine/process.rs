//! A single Stockfish process with async UCI I/O.
//!
//! stdin and the stdout line-stream are separately lockable so a `stop` can be
//! sent while a search loop is reading `info` lines. A background task reads
//! stdout into an unbounded channel.

use crate::error::{AppError, AppResult};
use crate::uci::{self, BestMove, InfoLine, OptionKind, PvLine, UciOption};
use serde::Serialize;
use std::collections::BTreeMap;
use std::process::Stdio;
use std::sync::Arc;
use std::time::Duration;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, ChildStdin};
use tokio::sync::{mpsc, Mutex};
use tokio::time::timeout;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EngineInfo {
    pub name: String,
    pub author: String,
    pub path: String,
    pub sha256: Option<String>,
    pub options: Vec<UciOption>,
    pub uci_elo_min: Option<i64>,
    pub uci_elo_max: Option<i64>,
    pub supports_limit_strength: bool,
    pub supports_wdl: bool,
}

pub struct EngineProcess {
    stdin: Arc<Mutex<ChildStdin>>,
    lines: Arc<Mutex<mpsc::UnboundedReceiver<String>>>,
    child: Arc<Mutex<Child>>,
    pub info: EngineInfo,
}

/// Search limits mapped to a UCI `go` command.
#[derive(Debug, Clone, Default)]
pub struct GoLimits {
    pub depth: Option<i64>,
    pub movetime_ms: Option<i64>,
    pub nodes: Option<i64>,
    pub multipv: Option<i64>,
}

pub struct SearchOutcome {
    pub best: Option<String>,
    pub ponder: Option<String>,
    pub lines: Vec<PvLine>,
}

impl EngineProcess {
    /// Spawn the engine at `path` and complete the UCI handshake.
    pub async fn spawn(path: &str, sha256: Option<String>) -> AppResult<Self> {
        let mut child = tokio::process::Command::new(path)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .kill_on_drop(true)
            .spawn()
            .map_err(|e| AppError::Engine(format!("spawn {path}: {e}")))?;

        let stdin = child
            .stdin
            .take()
            .ok_or_else(|| AppError::Engine("no stdin".into()))?;
        let stdout = child
            .stdout
            .take()
            .ok_or_else(|| AppError::Engine("no stdout".into()))?;

        let (tx, rx) = mpsc::unbounded_channel::<String>();
        tokio::spawn(async move {
            let mut reader = BufReader::new(stdout).lines();
            while let Ok(Some(line)) = reader.next_line().await {
                if tx.send(line).is_err() {
                    break;
                }
            }
        });

        let mut engine = EngineProcess {
            stdin: Arc::new(Mutex::new(stdin)),
            lines: Arc::new(Mutex::new(rx)),
            child: Arc::new(Mutex::new(child)),
            info: EngineInfo {
                name: "Stockfish".into(),
                author: String::new(),
                path: path.to_string(),
                sha256,
                options: Vec::new(),
                uci_elo_min: None,
                uci_elo_max: None,
                supports_limit_strength: false,
                supports_wdl: false,
            },
        };
        engine.handshake().await?;
        Ok(engine)
    }

    async fn send(&self, cmd: &str) -> AppResult<()> {
        let mut stdin = self.stdin.lock().await;
        stdin
            .write_all(cmd.as_bytes())
            .await
            .map_err(|e| AppError::Engine(format!("write: {e}")))?;
        stdin
            .write_all(b"\n")
            .await
            .map_err(|e| AppError::Engine(format!("write: {e}")))?;
        stdin
            .flush()
            .await
            .map_err(|e| AppError::Engine(format!("flush: {e}")))?;
        Ok(())
    }

    /// Send `uci`, read until `uciok`, and record id/options.
    async fn handshake(&mut self) -> AppResult<()> {
        self.send("uci").await?;
        let mut rx = self.lines.lock().await;
        let deadline = Duration::from_secs(10);
        loop {
            match timeout(deadline, rx.recv()).await {
                Ok(Some(line)) => {
                    let line = line.trim().to_string();
                    if let Some(rest) = line.strip_prefix("id name ") {
                        self.info.name = rest.to_string();
                    } else if let Some(rest) = line.strip_prefix("id author ") {
                        self.info.author = rest.to_string();
                    } else if line.starts_with("option name ") {
                        if let Some(opt) = uci::parse_option(&line) {
                            if opt.name == "UCI_Elo" && opt.kind == OptionKind::Spin {
                                self.info.uci_elo_min = opt.min;
                                self.info.uci_elo_max = opt.max;
                            }
                            if opt.name == "UCI_LimitStrength" {
                                self.info.supports_limit_strength = true;
                            }
                            if opt.name == "UCI_ShowWDL" {
                                self.info.supports_wdl = true;
                            }
                            self.info.options.push(opt);
                        }
                    } else if line == "uciok" {
                        break;
                    }
                }
                Ok(None) => return Err(AppError::Engine("engine closed during handshake".into())),
                Err(_) => return Err(AppError::Engine("handshake timeout".into())),
            }
        }
        drop(rx);
        self.is_ready().await
    }

    /// Send `isready` and wait for `readyok`.
    pub async fn is_ready(&self) -> AppResult<()> {
        self.send("isready").await?;
        let mut rx = self.lines.lock().await;
        loop {
            match timeout(Duration::from_secs(10), rx.recv()).await {
                Ok(Some(line)) if line.trim() == "readyok" => return Ok(()),
                Ok(Some(_)) => continue,
                Ok(None) => return Err(AppError::Engine("engine closed".into())),
                Err(_) => return Err(AppError::Engine("isready timeout".into())),
            }
        }
    }

    pub async fn set_option(&self, name: &str, value: &str) -> AppResult<()> {
        self.send(&format!("setoption name {name} value {value}"))
            .await
    }

    pub async fn new_game(&self) -> AppResult<()> {
        self.send("ucinewgame").await?;
        self.is_ready().await
    }

    pub async fn set_position(&self, fen: &str) -> AppResult<()> {
        self.send(&format!("position fen {fen}")).await
    }

    /// Request the engine to stop the current search.
    pub async fn stop(&self) -> AppResult<()> {
        self.send("stop").await
    }

    /// Run a search. `on_info` receives every parsed info line (for streaming).
    /// An overall `deadline` guards against a wedged process; on timeout we send
    /// `stop` and wait briefly for the `bestmove`.
    pub async fn search<F: FnMut(&InfoLine)>(
        &self,
        limits: &GoLimits,
        deadline: Duration,
        mut on_info: F,
    ) -> AppResult<SearchOutcome> {
        let mut go = String::from("go");
        if let Some(d) = limits.depth {
            go.push_str(&format!(" depth {d}"));
        }
        if let Some(mt) = limits.movetime_ms {
            go.push_str(&format!(" movetime {mt}"));
        }
        if let Some(n) = limits.nodes {
            go.push_str(&format!(" nodes {n}"));
        }
        self.send(&go).await?;

        let mut rx = self.lines.lock().await;
        // Keep the best line per multipv index.
        let mut by_pv: BTreeMap<i32, PvLine> = BTreeMap::new();
        let mut stopped = false;
        let start = tokio::time::Instant::now();
        // Grace period after the deadline to collect the `bestmove` once stopped.
        let grace = Duration::from_secs(3);

        let best: Option<BestMove> = loop {
            match timeout(Duration::from_millis(200), rx.recv()).await {
                Ok(Some(line)) => {
                    let line = line.trim();
                    if line.starts_with("info ") {
                        if let Some(info) = uci::parse_info(line) {
                            on_info(&info);
                            if !info.pv.is_empty()
                                || info.score_cp.is_some()
                                || info.mate_in.is_some()
                            {
                                let pv = PvLine::from_info(&info);
                                by_pv.insert(pv.multipv, pv);
                            }
                        }
                    } else if line.starts_with("bestmove") {
                        break uci::parse_bestmove(line);
                    }
                }
                Ok(None) => return Err(AppError::Engine("engine closed during search".into())),
                Err(_) => {
                    let elapsed = start.elapsed();
                    // Past the deadline: ask the engine to stop (once).
                    if elapsed >= deadline && !stopped {
                        self.send("stop").await.ok();
                        stopped = true;
                    }
                    // Still no bestmove well past the deadline: give up (wedged).
                    if stopped && elapsed >= deadline + grace {
                        return Err(AppError::Engine("search timed out (no bestmove)".into()));
                    }
                }
            }
        };

        let mut lines: Vec<PvLine> = by_pv.into_values().collect();
        lines.sort_by_key(|l| l.multipv);
        let (b, p) = match best {
            Some(bm) => (bm.best, bm.ponder),
            None => (None, None),
        };
        Ok(SearchOutcome {
            best: b,
            ponder: p,
            lines,
        })
    }

    /// Terminate the engine cleanly.
    pub async fn quit(&self) -> AppResult<()> {
        let _ = self.send("quit").await;
        let mut child = self.child.lock().await;
        let _ = child.kill().await;
        Ok(())
    }

    /// True if the underlying process is still alive.
    pub async fn is_alive(&self) -> bool {
        let mut child = self.child.lock().await;
        matches!(child.try_wait(), Ok(None))
    }
}
