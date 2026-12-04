//! Typed UCI data structures shared with the engine layer and (via serde) the
//! frontend.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum OptionKind {
    Check,
    Spin,
    Combo,
    Button,
    String,
}

impl OptionKind {
    // Infallible UCI-token mapper (unknown kinds fall back to String); this is
    // deliberately not the fallible `std::str::FromStr`.
    #[allow(clippy::should_implement_trait)]
    pub fn from_str(s: &str) -> Self {
        match s {
            "check" => OptionKind::Check,
            "spin" => OptionKind::Spin,
            "combo" => OptionKind::Combo,
            "button" => OptionKind::Button,
            _ => OptionKind::String,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UciOption {
    pub name: String,
    #[serde(rename = "type")]
    pub kind: OptionKind,
    pub default: Option<String>,
    pub min: Option<i64>,
    pub max: Option<i64>,
    #[serde(rename = "varValues")]
    pub var: Vec<String>,
}

#[derive(Debug, Clone, Default)]
pub struct InfoLine {
    pub depth: Option<i64>,
    pub sel_depth: Option<i64>,
    pub multipv: Option<i32>,
    pub score_cp: Option<i64>,
    pub mate_in: Option<i64>,
    pub wdl: Option<[i32; 3]>,
    pub nodes: Option<i64>,
    pub nps: Option<i64>,
    pub time_ms: Option<i64>,
    pub pv: Vec<String>,
}

#[derive(Debug, Clone)]
pub struct BestMove {
    pub best: Option<String>,
    pub ponder: Option<String>,
}

/// A principal variation line, serialized to the frontend (`PvLine`).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PvLine {
    pub multipv: i32,
    pub depth: i64,
    pub sel_depth: Option<i64>,
    pub score_cp: Option<i64>,
    pub mate_in: Option<i64>,
    pub wdl: Option<[i32; 3]>,
    pub nodes: Option<i64>,
    pub nps: Option<i64>,
    pub time_ms: Option<i64>,
    pub pv: Vec<String>,
}

impl PvLine {
    pub fn from_info(info: &InfoLine) -> Self {
        PvLine {
            multipv: info.multipv.unwrap_or(1),
            depth: info.depth.unwrap_or(0),
            sel_depth: info.sel_depth,
            score_cp: info.score_cp,
            mate_in: info.mate_in,
            wdl: info.wdl,
            nodes: info.nodes,
            nps: info.nps,
            time_ms: info.time_ms,
            pv: info.pv.clone(),
        }
    }
}
