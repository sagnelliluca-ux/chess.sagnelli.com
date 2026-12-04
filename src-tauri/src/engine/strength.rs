//! Custom strength controller: pick a move among the engine's MultiPV
//! candidates for target ELOs *below* Stockfish's native `UCI_Elo` floor.
//!
//! The engine still evaluates honestly at a reduced budget; we only choose
//! which of its real candidate lines to play. Selection is a seeded softmax
//! over Expected-Points loss with a hard cap on how much EP we are willing to
//! throw away, so the bot is weaker but never plays absurd moves. It is fully
//! reproducible from `(fen, seed)`.

use crate::uci::PvLine;

/// Convert a centipawn score (from the mover's perspective) to Expected
/// Points in `[0, 1]` via a logistic. Mates collapse to 1.0 / 0.0. This is our
/// own documented model, not an engine output.
pub fn line_ep(line: &PvLine) -> f64 {
    if let Some(mate) = line.mate_in {
        return if mate > 0 { 1.0 } else { 0.0 };
    }
    let cp = line.score_cp.unwrap_or(0) as f64;
    1.0 / (1.0 + 10f64.powf(-cp / 400.0))
}

/// Parameters for the custom controller, derived frontend-side from the target
/// ELO and style and passed through the command boundary.
#[derive(Debug, Clone)]
pub struct ControllerParams {
    /// Softmax temperature (higher = more random among candidates).
    pub temperature: f64,
    /// Maximum EP we will sacrifice vs. the best line.
    pub max_ep_loss: f64,
    /// Number of MultiPV candidates to consider (also the `MultiPV` option).
    pub candidates: u32,
    /// PRNG seed for reproducibility.
    pub seed: u64,
}

/// Pick a move (UCI string) from the candidate lines. Lines must be ordered so
/// that `multipv == 1` is the engine's best. Returns `None` only if there are
/// no usable candidates.
pub fn select_candidate(lines: &[PvLine], params: &ControllerParams) -> Option<String> {
    let mut scored: Vec<(f64, &str)> = Vec::new();
    for line in lines {
        let Some(mv) = line.pv.first() else { continue };
        scored.push((line_ep(line), mv.as_str()));
    }
    if scored.is_empty() {
        return None;
    }
    // Best EP is the maximum across candidates (line 1 should already be best,
    // but we take the max defensively).
    let best_ep = scored.iter().fold(f64::MIN, |a, &(ep, _)| a.max(ep));

    // Keep candidates within the EP-loss budget.
    let mut pool: Vec<(f64, &str)> = scored
        .iter()
        .filter(|&&(ep, _)| best_ep - ep <= params.max_ep_loss + 1e-9)
        .copied()
        .collect();
    if pool.is_empty() {
        pool.push(scored[0]);
    }

    // Softmax weights over -loss/temperature.
    let temp = params.temperature.max(1e-3);
    let weights: Vec<f64> = pool
        .iter()
        .map(|&(ep, _)| (-(best_ep - ep) / temp).exp())
        .collect();
    let total: f64 = weights.iter().sum();
    if total <= 0.0 || !total.is_finite() {
        return Some(pool[0].1.to_string());
    }

    // Seeded weighted pick.
    let r = unit_from_seed(params.seed) * total;
    let mut acc = 0.0;
    for (i, w) in weights.iter().enumerate() {
        acc += w;
        if r <= acc {
            return Some(pool[i].1.to_string());
        }
    }
    Some(pool[pool.len() - 1].1.to_string())
}

/// Deterministic uniform in `[0, 1)` from a seed (splitmix64 → float).
fn unit_from_seed(seed: u64) -> f64 {
    let mut z = seed.wrapping_add(0x9E37_79B9_7F4A_7C15);
    z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
    z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
    z ^= z >> 31;
    // Top 53 bits → f64 in [0,1).
    ((z >> 11) as f64) / ((1u64 << 53) as f64)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn line(multipv: i32, cp: Option<i64>, mate: Option<i64>, mv: &str) -> PvLine {
        PvLine {
            multipv,
            depth: 12,
            sel_depth: None,
            score_cp: cp,
            mate_in: mate,
            wdl: None,
            nodes: None,
            nps: None,
            time_ms: None,
            pv: vec![mv.to_string()],
        }
    }

    #[test]
    fn mate_collapses_to_extremes() {
        assert_eq!(line_ep(&line(1, None, Some(3), "a")), 1.0);
        assert_eq!(line_ep(&line(1, None, Some(-3), "a")), 0.0);
    }

    #[test]
    fn equal_position_is_half_a_point() {
        let ep = line_ep(&line(1, Some(0), None, "a"));
        assert!((ep - 0.5).abs() < 1e-9);
    }

    #[test]
    fn tight_budget_forces_the_best_move() {
        let lines = vec![
            line(1, Some(40), None, "e2e4"),
            line(2, Some(-300), None, "a2a3"),
        ];
        let params = ControllerParams {
            temperature: 0.5,
            max_ep_loss: 0.02,
            candidates: 2,
            seed: 123,
        };
        // Only the best line fits the budget regardless of seed.
        for seed in 0..50 {
            let p = ControllerParams {
                seed,
                ..params.clone()
            };
            assert_eq!(select_candidate(&lines, &p).as_deref(), Some("e2e4"));
        }
    }

    #[test]
    fn loose_budget_sometimes_picks_a_weaker_move() {
        let lines = vec![
            line(1, Some(20), None, "e2e4"),
            line(2, Some(-10), None, "d2d4"),
            line(3, Some(-40), None, "g1f3"),
        ];
        let params = ControllerParams {
            temperature: 1.0,
            max_ep_loss: 0.9,
            candidates: 3,
            seed: 0,
        };
        let mut seen_non_best = false;
        for seed in 0..200 {
            let p = ControllerParams {
                seed,
                ..params.clone()
            };
            if select_candidate(&lines, &p).as_deref() != Some("e2e4") {
                seen_non_best = true;
                break;
            }
        }
        assert!(seen_non_best, "loose budget should occasionally deviate");
    }

    #[test]
    fn selection_is_reproducible_for_a_seed() {
        let lines = vec![
            line(1, Some(20), None, "e2e4"),
            line(2, Some(-10), None, "d2d4"),
            line(3, Some(-40), None, "g1f3"),
        ];
        let params = ControllerParams {
            temperature: 1.0,
            max_ep_loss: 0.9,
            candidates: 3,
            seed: 42,
        };
        let a = select_candidate(&lines, &params);
        let b = select_candidate(&lines, &params);
        assert_eq!(a, b);
    }
}
