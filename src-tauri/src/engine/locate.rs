//! Locating the Stockfish executable through controlled paths only, and
//! computing its SHA-256 for integrity verification. The frontend can never
//! supply an arbitrary path.

use crate::error::{AppError, AppResult};
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};

/// Platform-specific bundled executable names, most-optimized first.
fn bundled_names() -> &'static [&'static str] {
    if cfg!(target_os = "windows") {
        &[
            "stockfish-windows-x86-64-avx2.exe",
            "stockfish-windows-x86-64.exe",
            "stockfish.exe",
        ]
    } else if cfg!(target_os = "macos") {
        &[
            "stockfish-macos-m1-apple-silicon",
            "stockfish-macos-x86-64",
            "stockfish",
        ]
    } else {
        &[
            "stockfish-ubuntu-x86-64-avx2",
            "stockfish-ubuntu-x86-64",
            "stockfish",
        ]
    }
}

/// Development-time fallback locations (never used to run an arbitrary path from
/// the frontend; these are fixed, well-known system locations).
fn dev_candidates() -> Vec<PathBuf> {
    let mut v = Vec::new();
    if let Ok(p) = std::env::var("STOCKFISH_PATH") {
        v.push(PathBuf::from(p));
    }
    for p in [
        "/usr/games/stockfish",
        "/usr/local/bin/stockfish",
        "/usr/bin/stockfish",
        "/opt/homebrew/bin/stockfish",
    ] {
        v.push(PathBuf::from(p));
    }
    v
}

/// Find the engine: bundled resource dir first, then system locations.
pub fn find_stockfish(resource_dir: Option<&Path>) -> AppResult<PathBuf> {
    if let Some(dir) = resource_dir {
        let sf = dir.join("stockfish");
        for name in bundled_names() {
            let candidate = sf.join(name);
            if candidate.is_file() {
                return Ok(candidate);
            }
        }
    }
    for candidate in dev_candidates() {
        if candidate.is_file() {
            return Ok(candidate);
        }
    }
    // Last resort: search PATH for `stockfish`.
    if let Ok(path) = std::env::var("PATH") {
        let exe = if cfg!(windows) {
            "stockfish.exe"
        } else {
            "stockfish"
        };
        for dir in std::env::split_paths(&path) {
            let candidate = dir.join(exe);
            if candidate.is_file() {
                return Ok(candidate);
            }
        }
    }
    Err(AppError::Engine(
        "Stockfish executable not found (bundled resource missing and not on system)".into(),
    ))
}

/// Compute the SHA-256 hex digest of a file.
pub fn sha256_file(path: &Path) -> AppResult<String> {
    let bytes = std::fs::read(path)?;
    let mut hasher = Sha256::new();
    hasher.update(&bytes);
    Ok(hex(&hasher.finalize()))
}

fn hex(bytes: &[u8]) -> String {
    let mut s = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        s.push_str(&format!("{b:02x}"));
    }
    s
}
