//! Offline ELO calibration harness.
//!
//! Plays automated matches between a target engine configuration and native
//! `UCI_Elo` anchors, then estimates the configuration's effective rating with
//! a confidence interval. Full implementation lands in milestone 4; this entry
//! point is wired up now so the binary builds from the start.

fn main() {
    eprintln!("chess-sagnelli calibrate — the calibration harness is implemented in milestone 4.");
    eprintln!(
        "It will run anchored self-play matches and write results to the elo_calibrations table."
    );
    std::process::exit(0);
}
