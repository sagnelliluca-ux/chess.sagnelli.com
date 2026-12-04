# ELO & Strength Control

## Goal

The selected ELO (100–3200, any integer) must really control the bot's strength.
We distinguish **target ELO** (what the user picked) from **estimated ELO** (what
measurement suggests the configuration actually plays at). We never claim an
exact FIDE/Chess.com equivalence.

## Mapping target ELO → engine parameters

1. **Read the native range** from the UCI handshake (`UCI_Elo` min..max). On the
   reference build this is 1320–3190.
2. **Inside the native range**: set `UCI_LimitStrength true` and `UCI_Elo
   <target>`. This is Stockfish's own calibrated weakening.
3. **Below the native floor** (e.g. 100–1319): use the **custom strength
   controller** (below). We do not hard-code 1320/3190 — the floor/ceiling come
   from the handshake.
4. Search budget (depth/movetime/nodes) is also scaled with target ELO so very
   low ratings do not get super-human tactical depth.

## Custom strength controller

For sub-native targets, instead of random moves:

1. Ask the engine for **N candidate moves** (`MultiPV`) at a reduced
   depth/nodes budget.
2. Read each candidate's evaluation and compute its **Expected-Points loss**
   versus the best candidate (same model as Game Review).
3. Apply a **softmax** over `-loss / temperature`. Temperature and a maximum
   acceptable loss both increase as target ELO decreases.
4. Sample a candidate with a **seeded PRNG** (reproducible for tests and
   calibration).
5. **Filter out nonsensical sacrifices**: a candidate that hangs material
   without compensation is suppressed unless nothing better exists. Weakness is
   produced by *preferring slightly worse but still coherent* moves, never by
   random blunders or senseless sacrifices.

This keeps low-ELO play believable: it drifts and errs, but the game still makes
positional sense.

## Styles

`balanced`, `aggressive`, `defensive`, `positional` reweight the softmax among
**real engine candidates**, bounded so the chosen move's EP loss stays within a
small ε of what the style-neutral controller would accept:

- aggressive → bonus for captures, checks, piece activity;
- defensive → bonus for king safety, threat prevention;
- positional → bonus for pawn structure, central control, development.

Styles never introduce an evaluation that contradicts Stockfish.

## Calibration (`calibrate` binary)

Estimating absolute ELO requires anchored measurement, not just self-play.

- Play automated games from varied opening positions, alternating colors.
- Opponents: native `UCI_Elo` anchors of known setting (a technically valid
  comparison base), plus optional configuration-vs-configuration matches for
  relative differences.
- Record results; estimate rating with a logistic/BayesElo fit and report a
  **confidence interval**.
- Persist to `elo_calibrations` with engine version, config, games played,
  score, estimate and CI.

Honesty rules enforced in the UI:
- show **target** and **estimated** ELO separately;
- show the CI when available;
- if evidence is insufficient (too few games), show **"sin calibrar"** rather
  than a fabricated number;
- never assert exact FIDE/Chess.com equivalence; self-play alone measures
  relative, not absolute, strength.

Status: controller + mapping specified here and implemented in milestone 4; the
calibration binary runs anchored matches and writes CIs. Estimated-ELO values
are only shown once enough games have been run.
