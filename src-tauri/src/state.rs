//! Shared application state held in Tauri's managed state.

use crate::database::Db;
use crate::engine::EngineManager;
use crate::error::AppResult;
use std::path::PathBuf;
use std::sync::Arc;
use tokio::sync::Mutex;

pub struct AppState {
    pub db: Db,
    /// Directory where bundled resources (incl. Stockfish) live, if any.
    resource_dir: Option<PathBuf>,
    /// The engine manager, discovered lazily on first use so the app starts
    /// even when Stockfish is absent (e.g. in the browser-mock dev flow).
    engine: Mutex<Option<Arc<EngineManager>>>,
}

impl AppState {
    pub fn new(db: Db, resource_dir: Option<PathBuf>) -> Self {
        Self {
            db,
            resource_dir,
            engine: Mutex::new(None),
        }
    }

    /// Get the engine manager, discovering (locating + hashing Stockfish) on
    /// first call. Errors if the binary cannot be found.
    pub async fn engine(&self) -> AppResult<Arc<EngineManager>> {
        let mut slot = self.engine.lock().await;
        if slot.is_none() {
            let mgr = EngineManager::discover(self.resource_dir.clone())?;
            *slot = Some(Arc::new(mgr));
        }
        Ok(slot.as_ref().unwrap().clone())
    }

    /// Shut down engines if they were started. Best-effort.
    pub async fn shutdown_engine(&self) {
        if let Some(mgr) = self.engine.lock().await.as_ref() {
            mgr.shutdown().await;
        }
    }
}
