# Engine Integration (Stockfish / UCI)

## Principle

Stockfish is the **only** chess engine for real decisions and evaluations. The
app never substitutes its own evaluation for Stockfish's. The browser-only
fallback engine exists solely so the UI runs without the desktop shell and is
always reported as `mock-fallback`.

## Engine Manager (Rust)

Responsibilities:
- Locate the executable through controlled paths only (bundled resource dir
  first; on a dev machine, PATH / `/usr/games/stockfish`). Never run an
  arbitrary path supplied by the frontend.
- Verify integrity (SHA-256 against the pinned value) before use in a release.
- Spawn and own the process lifecycle; recover from crashes; kill all child
  processes on app exit.
- Speak UCI on a dedicated async task so the UI thread never blocks.

### UCI handshake and commands

Implemented commands: `uci`, `isready`, `setoption`, `ucinewgame`, `position`,
`go`, `stop`, `quit`. The manager waits for the matching response before
considering a command complete:

- `uci` → read every `id`/`option` line until `uciok`. Options are parsed into a
  typed model; **the announced `UCI_Elo` min/max is read from the handshake, not
  hard-coded.**
- `isready` → `readyok` after each `setoption` batch and before each search.
- `go` → stream `info` lines (depth, score cp/mate, multipv, nodes, nps, time,
  wdl, pv) until `bestmove`.
- `stop` → request stop, then still wait for `bestmove`.

Timeouts, cancellation and restart-on-hang are enforced so a wedged process
cannot stall the app.

### Observed options (Stockfish 16, this dev machine)

```
Skill Level     spin 0..20 (default 20)
UCI_LimitStrength check (default false)
UCI_Elo         spin 1320..3190 (default 1320)
UCI_ShowWDL     check (default false)
Threads, Hash, MultiPV, ...
```

These values are detected at runtime, not assumed; a different build may differ.

## Two profiles

| Profile | Purpose | Strength | Budget |
|---------|---------|----------|--------|
| play | Opponent moves | Limited to target ELO | `playThreads` / `playHashMb` |
| analysis | Review / analysis board / training | Max reasonable (depth + MultiPV) | `analysisThreads` / `analysisHashMb` |

The two never share a process. When the play engine must move, any running
analysis is paused (`stop`) to free CPU.

## Events

- `engine://status` — `{ kind, state }` where state is uninitialized / starting
  / ready(info) / thinking / error(message).
- `analysis://progress` — streamed `SearchProgress` with current PV lines and
  depth, correlated by `requestId`.

## Strength control

See `docs/ELO_CALIBRATION.md`. In the native range the engine's own
`UCI_LimitStrength` + `UCI_Elo` are used. Below the native floor a custom
candidate-selection controller is used (reproducible via seed). Styles reweight
among **real** engine candidates; they never contradict Stockfish with an
invented evaluation.

## Caching

Evaluations are cached in SQLite keyed by `fen | engine_version | depth | nodes
| movetime | multipv | relevant options`. An evaluation is never reused when any
search parameter differs.

## Bundling

The official Windows binary (x86-64 AVX2, with a generic x86-64 fallback) is
fetched at build time, hash-verified against `stockfish.lock.json`, and bundled
as a Tauri resource. NNUE networks are embedded in modern official builds, so no
separate network download is required. First launch does not depend on
downloading any indispensable component. Status: **implemented, verified on
Windows pending** (built in CI; clean-install check is a user step — see
`docs/TESTING.md`).
