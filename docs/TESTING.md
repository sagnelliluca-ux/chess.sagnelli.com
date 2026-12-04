# Testing Strategy

Executed results live in `TEST_REPORT.md`; this doc describes the plan and how
to run everything.

## Layers

### Unit (TypeScript, Vitest)
Pure domain logic, no UI/Tauri:
- chess rules usage (legal moves, castling, en passant, promotion, check, mate,
  draws) via chess.js wrappers;
- color/perspective correctness;
- Expected Points (incl. mate/terminal cases);
- classification thresholds and priority (fixtures from known games);
- accuracy formula stability;
- Glicko-2 rating updates;
- ELO validation and the strength controller (seeded → deterministic);
- PGN/FEN round-trips.

```bash
npm run test
```

### Unit + integration (Rust, cargo)
- UCI line parser and option model;
- Engine Manager handshake, options, go/stop, cancellation, recovery — run
  against a real Stockfish binary when present (located on PATH /
  `/usr/games/stockfish`), otherwise skipped with a notice;
- database migrations, CRUD, transactions, cascade, persistence/recovery.

```bash
cd src-tauri && cargo test
```

### ELO calibration tests
A calibration suite checks min/max/intermediate targets, the native-range path,
the sub-native controller, color alternation and consistency. Estimated ELO is
reported with a CI and is **not** presented as validated until enough games have
run.

### Game Review tests
Reference games with known errors assert: the move played, the best
alternative, EP lost, the category, the eval, the variation, perspective, and
special moves (mate, sacrifices, unique defenses, missed chances).

### End-to-end (Playwright)
Runs against the web build with the mock backend so CI needs no WebKitGTK:
open app → navigate → set ELO by numeric field (e.g. 1873) → match it on the
slider → start a game → play → finish → save → open Game Review → inspect moves
→ view stats → generate an exercise. A smoke variant drives the real desktop
binary under `tauri-driver`/xvfb on Linux where feasible.

```bash
npm run e2e
```

### Offline test
With the network disabled: the app starts, Stockfish works, you can play,
analyze, save and browse history. No feature calls an external service.

## CI

`.github/workflows/ci.yml`: install, typecheck, lint, Vitest, cargo test, Linux
build. `.github/workflows/release.yml` on `windows-latest`: fetch + hash-verify
Stockfish, `tauri build` (NSIS/MSI), publish artifacts — only when tests and the
build succeed.

## Manual Windows acceptance (user step)

The clean-install flow (install on a Windows machine without Node/Rust/dev
tools, first launch, SQLite init, play, analyze, save, restart with data
intact, uninstall) must be run by the user on real Windows. Until then the
installer is reported as *implemented, not verified on Windows*. A step-by-step
checklist matching spec §75 is provided with each release.
