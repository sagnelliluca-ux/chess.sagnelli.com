# Architecture

## Overview

Chess Sagnelli is a Tauri 2 desktop app. The UI is a React/TypeScript single
page; the native side is Rust. They communicate through typed Tauri commands
(request/response) and events (streaming).

```
┌───────────────────────────────────────────────────────────────┐
│ WebView (React + TypeScript)                                    │
│                                                                 │
│  features/ (play, analysis, game-review, training, stats,       │
│            library, settings, board, bots, engine)              │
│  components/ui  ← design system                                 │
│  domain/        ← pure logic (EP, classify, accuracy, rating,   │
│                    strength, pgn, fen, openings, explain)       │
│  services/      ← dataService, engineService, ipc               │
│      │                 │                                        │
│      │ invoke/events   │ invoke/events                          │
└──────┼─────────────────┼────────────────────────────────────────┘
       ▼                 ▼
┌───────────────────────────────────────────────────────────────┐
│ Rust (src-tauri)                                                │
│  commands/   ← thin, typed, validated command handlers          │
│  database/   ← rusqlite, versioned migrations, repositories     │
│  uci/        ← UCI line parser + option model                   │
│  engine/     ← process lifecycle, play/analysis pools, queue    │
│  storage/    ← backup/export                                    │
│       │                                                         │
│       ▼                                                         │
│  SQLite (app-data dir)   Stockfish processes (stdin/stdout UCI) │
└───────────────────────────────────────────────────────────────┘
```

## Responsibility split

- **React** draws and orchestrates: board, panels, charts, navigation,
  interactions, visualization. No engine process handling in components.
- **TypeScript domain layer** holds pure, unit-tested logic (Expected Points,
  classification, accuracy, Glicko-2, the custom strength controller, PGN/FEN
  helpers, opening lookup, explanation templating). It depends on nothing from
  React or Tauri, so it runs in Node/Vitest.
- **Rust** owns side effects the browser can't do safely: spawning and talking
  to Stockfish over UCI, the SQLite database and migrations, file dialogs for
  PGN, and resource budgeting.
- **chess.js** is the single source of truth for rules, legality, SAN/FEN and
  PGN. Rust never re-implements chess rules; it forwards FEN and UCI moves to
  the engine. This avoids two rule engines disagreeing.

## Rules of thumb

- Each Tauri command has a typed input and output and returns a structured
  `AppError`. Commands validate then delegate.
- Long operations (analysis) stream progress via events and are cancellable;
  they never block the play path.
- The frontend depends only on the `services/` facades. In a plain browser
  (tests, web preview) those facades fall back to a mock backend
  (`services/mock/*`) so the whole UI is runnable without the desktop shell.
  The fallback engine is explicitly labelled `mock-fallback` and is never
  presented as Stockfish.

## Two engine profiles

Two independent Stockfish processes (see `docs/ENGINE_INTEGRATION.md`):

- **play** — plays against the user; strength limited to the configured ELO.
- **analysis** — studies positions at maximum reasonable strength for Game
  Review, the analysis board and training generation.

They are budgeted separately (Threads/Hash) so they do not compete; analysis is
paused when the play engine needs to think.

## Data & reproducibility

Every analysis result stores the engine version and search parameters (depth,
movetime, nodes, MultiPV, player rating) so any evaluation can be reproduced.
The evaluation cache keys on all of these plus the FEN. See
`docs/DATA_MODEL.md`.

## Offline

No feature calls an external service. Stockfish is bundled; the opening book is
embedded; all data is local SQLite. The app is fully functional with the network
disconnected.
