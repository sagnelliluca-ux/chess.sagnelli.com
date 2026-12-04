//! UCI protocol parsing: engine `option` declarations, `info` search lines and
//! `bestmove`. Pure functions with no I/O so they are fully unit-testable.

pub mod types;

pub use types::*;

/// Parse an `option name ... type ...` declaration line.
///
/// Example:
/// `option name UCI_Elo type spin default 1320 min 1320 max 3190`
pub fn parse_option(line: &str) -> Option<UciOption> {
    let line = line.trim();
    let rest = line.strip_prefix("option name ")?;
    // Split off " type " which separates the (possibly spaced) name from the spec.
    let type_idx = rest.find(" type ")?;
    let name = rest[..type_idx].trim().to_string();
    let spec = &rest[type_idx + 6..];
    let mut tokens = spec.split_whitespace();
    let kind = tokens.next()?.to_string();

    let mut default: Option<String> = None;
    let mut min: Option<i64> = None;
    let mut max: Option<i64> = None;
    let mut var: Vec<String> = Vec::new();

    // Re-tokenize to capture multi-word `default` and repeated `var` values.
    let words: Vec<&str> = spec.split_whitespace().collect();
    let mut i = 1; // skip the type keyword
    while i < words.len() {
        match words[i] {
            "default" => {
                let mut val = Vec::new();
                i += 1;
                while i < words.len() && !matches!(words[i], "min" | "max" | "var") {
                    val.push(words[i]);
                    i += 1;
                }
                default = Some(val.join(" "));
            }
            "min" => {
                i += 1;
                if i < words.len() {
                    min = words[i].parse().ok();
                    i += 1;
                }
            }
            "max" => {
                i += 1;
                if i < words.len() {
                    max = words[i].parse().ok();
                    i += 1;
                }
            }
            "var" => {
                i += 1;
                if i < words.len() {
                    var.push(words[i].to_string());
                    i += 1;
                }
            }
            _ => i += 1,
        }
    }

    Some(UciOption {
        name,
        kind: OptionKind::from_str(&kind),
        default,
        min,
        max,
        var,
    })
}

/// Parse an `info ...` search line into structured data. Unknown fields are
/// ignored. Returns None for lines that carry no useful search data (e.g.
/// `info string ...`).
pub fn parse_info(line: &str) -> Option<InfoLine> {
    let line = line.trim();
    let rest = line.strip_prefix("info ")?;
    if rest.starts_with("string") {
        return None;
    }
    let words: Vec<&str> = rest.split_whitespace().collect();
    let mut info = InfoLine::default();
    let mut has_data = false;
    let mut i = 0;
    while i < words.len() {
        match words[i] {
            "depth" => {
                info.depth = next_i64(&words, &mut i);
                has_data = true;
            }
            "seldepth" => info.sel_depth = next_i64(&words, &mut i),
            "multipv" => info.multipv = next_i64(&words, &mut i).map(|v| v as i32),
            "nodes" => info.nodes = next_i64(&words, &mut i),
            "nps" => info.nps = next_i64(&words, &mut i),
            "time" => info.time_ms = next_i64(&words, &mut i),
            "score" => {
                i += 1;
                if i < words.len() {
                    match words[i] {
                        "cp" => {
                            i += 1;
                            info.score_cp = words.get(i).and_then(|v| v.parse().ok());
                        }
                        "mate" => {
                            i += 1;
                            info.mate_in = words.get(i).and_then(|v| v.parse().ok());
                        }
                        _ => {}
                    }
                    has_data = true;
                }
            }
            "wdl" => {
                let w = next_i64(&words, &mut i);
                let d = next_i64(&words, &mut i);
                let l = next_i64(&words, &mut i);
                if let (Some(w), Some(d), Some(l)) = (w, d, l) {
                    info.wdl = Some([w as i32, d as i32, l as i32]);
                }
            }
            "pv" => {
                // Everything after `pv` is the move list.
                info.pv = words[i + 1..].iter().map(|s| s.to_string()).collect();
                has_data = true;
                break;
            }
            _ => {}
        }
        i += 1;
    }
    if has_data {
        Some(info)
    } else {
        None
    }
}

/// Parse a `bestmove <move> [ponder <move>]` line.
pub fn parse_bestmove(line: &str) -> Option<BestMove> {
    let line = line.trim();
    let rest = line.strip_prefix("bestmove ")?;
    let mut words = rest.split_whitespace();
    let best = words.next()?.to_string();
    let best = if best == "(none)" { None } else { Some(best) };
    let mut ponder = None;
    if let Some(tok) = words.next() {
        if tok == "ponder" {
            ponder = words.next().map(|s| s.to_string());
        }
    }
    Some(BestMove { best, ponder })
}

fn next_i64(words: &[&str], i: &mut usize) -> Option<i64> {
    *i += 1;
    words.get(*i).and_then(|v| v.parse().ok())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_spin_option_with_range() {
        let o = parse_option("option name UCI_Elo type spin default 1320 min 1320 max 3190")
            .unwrap();
        assert_eq!(o.name, "UCI_Elo");
        assert_eq!(o.kind, OptionKind::Spin);
        assert_eq!(o.default.as_deref(), Some("1320"));
        assert_eq!(o.min, Some(1320));
        assert_eq!(o.max, Some(3190));
    }

    #[test]
    fn parses_check_option() {
        let o = parse_option("option name UCI_LimitStrength type check default false").unwrap();
        assert_eq!(o.kind, OptionKind::Check);
        assert_eq!(o.default.as_deref(), Some("false"));
    }

    #[test]
    fn parses_combo_option_with_vars() {
        let o =
            parse_option("option name Style type combo default Normal var Solid var Normal var Risky")
                .unwrap();
        assert_eq!(o.kind, OptionKind::Combo);
        assert_eq!(o.var, vec!["Solid", "Normal", "Risky"]);
    }

    #[test]
    fn parses_option_name_with_spaces() {
        let o = parse_option("option name Skill Level type spin default 20 min 0 max 20").unwrap();
        assert_eq!(o.name, "Skill Level");
        assert_eq!(o.max, Some(20));
    }

    #[test]
    fn parses_info_with_cp_and_pv() {
        let info =
            parse_info("info depth 20 seldepth 28 multipv 1 score cp 34 nodes 1000000 nps 500000 time 2000 pv e2e4 e7e5 g1f3")
                .unwrap();
        assert_eq!(info.depth, Some(20));
        assert_eq!(info.multipv, Some(1));
        assert_eq!(info.score_cp, Some(34));
        assert_eq!(info.mate_in, None);
        assert_eq!(info.pv, vec!["e2e4", "e7e5", "g1f3"]);
        assert_eq!(info.nodes, Some(1_000_000));
    }

    #[test]
    fn parses_info_with_mate_and_wdl() {
        let info =
            parse_info("info depth 15 score mate 3 wdl 1000 0 0 pv d1h5 e8e7").unwrap();
        assert_eq!(info.mate_in, Some(3));
        assert_eq!(info.wdl, Some([1000, 0, 0]));
        assert_eq!(info.pv, vec!["d1h5", "e8e7"]);
    }

    #[test]
    fn ignores_info_string_lines() {
        assert!(parse_info("info string NNUE evaluation using nn-xxx.nnue").is_none());
    }

    #[test]
    fn parses_bestmove_with_ponder() {
        let bm = parse_bestmove("bestmove e2e4 ponder e7e5").unwrap();
        assert_eq!(bm.best.as_deref(), Some("e2e4"));
        assert_eq!(bm.ponder.as_deref(), Some("e7e5"));
    }

    #[test]
    fn parses_bestmove_none() {
        let bm = parse_bestmove("bestmove (none)").unwrap();
        assert_eq!(bm.best, None);
    }
}
