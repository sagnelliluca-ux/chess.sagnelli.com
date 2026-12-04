# Move Classification & Accuracy Model

This is an **original, documented, reproducible** implementation inspired by the
public descriptions of Chess.com's "Classification V2" and Game Review. It is
not their proprietary code and does not reproduce any secret formula. References:
Chess.com help articles on how moves are classified and how Game Review works.

## Expected Points (EP)

EP is the expected game result for the side to move: `EP = P(win) + 0.5·P(draw)`,
in `[0, 1]`.

Inputs:
- Stockfish evaluation (centipawns, or mate).
- The player's **estimated rating** (kept independently from the bot ELO; editable
  in the profile; a clearly-flagged default when unset).
- Side to move / phase context.
- Stockfish **WDL** (`UCI_ShowWDL`) when available; otherwise a logistic model
  from centipawns.

Model (documented, our own):
- Mate for the side to move → EP = 1 (mate against → 0).
- With WDL permille `(w,d,l)` from side to move: `EP = (w + 0.5·d)/1000`.
- Otherwise `EP = 1 / (1 + 10^(-cp_eff / S))`, where `cp_eff` is the centipawn
  score from the mover's perspective and `S` is a scale that **tightens as the
  player's rating rises** (stronger players convert small edges more reliably).

Perspective is always the mover's. We never mix White-relative and
Black-relative evaluations.

## EP lost

`EP_lost = EP(before, best move available) − EP(after the move actually played)`,
from the perspective of the player who moved. Terminal positions (mate, stalemate,
draws) are handled explicitly. A move that *improves* the player's position never
counts as a loss — a sign/perspective inversion bug would do that, and tests guard
against it.

## Ordinary categories (public reference thresholds)

EP lost → category, half-open intervals, numeric tolerance `1e-4` near zero:

| Category | EP lost |
|----------|---------|
| Best | == 0 (within tolerance) |
| Excellent | (0, 0.02] |
| Good | (0.02, 0.05] |
| Inaccuracy | (0.05, 0.10] |
| Mistake | (0.10, 0.20] |
| Blunder | (0.20, 1.00] |

## Special categories

Priority order (highest wins): **Book > Brilliant > Great > Best > Miss > ordinary**.

- **Book** — position matches the embedded ECO opening dataset. Not every early
  move is Book; only moves still in known theory.
- **Brilliant** — the move is best or near-best **and** sacrifices material
  (verified by a material-balance / SEE check on the real line), the sacrifice is
  justified (EP after ≥ ~0.5), and the player was **not already completely winning**
  (EP before < ~0.9). The player's rating calibrates difficulty. Not every
  sacrifice is Brilliant.
- **Great** — a critical, near-unique good move: the 2nd-best line is clearly
  worse (EP drop > ~0.15), or the move flips the result category (lost→equal,
  equal→winning), or it is the only defense. A merely good move is not Great.
- **Miss** — after the opponent erred, a significant chance to win or decisively
  improve existed and was not taken (depends on EP before vs after).

Each stored result keeps: category, eval before/after, EP before/after, EP lost,
best move, PV lines, an evidence-based explanation, depth, time, engine version
and the configuration used — enough to reproduce the analysis.

## Explanations

Explanations are templated from **verified facts only**: a claim of a capture,
check or "mate in N" must correspond to the actual PV, validated with chess.js.
When information is insufficient, the explanation stays objective and limited. We
never generate prose that invents threats, checks, captures or combinations.
Tests assert each generated statement matches the real move/PV.

## Accuracy (0–100)

Per-move accuracy from EP lost:

`acc_move = 100 · exp(−k · EP_lost)` with a documented `k` (≈ 5–6), clamped to
`[0, 100]`.

Game accuracy is **not** a plain average of categories. It combines:
- the **harmonic-style aggregation** of per-move accuracies (so one great move
  can't mask several poor ones), and
- a weighting by position **volatility** (mistakes in sharp positions matter more
  than in dead-drawn ones),

producing a stable, explainable 0–100 value. A single move cannot artificially
dominate the whole-game number. This is our own formula; it is **not** CAPS nor
Chess.com's private algorithm.
