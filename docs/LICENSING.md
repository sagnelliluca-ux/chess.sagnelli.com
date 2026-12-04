# Licensing Strategy

## Why GPL-3.0

The product bundles the official **Stockfish** engine, which is GPL-3.0. Shipping
a GPL program as part of the distributed whole requires distributing under
GPL-compatible terms, so **Chess Sagnelli is GPL-3.0-or-later** (`LICENSE`).

## Stockfish redistribution

- We ship the **official, unmodified** Stockfish binary.
- The exact version and SHA-256 of every bundled artifact are recorded in
  `src-tauri/resources/stockfish/stockfish.lock.json`.
- The binary is fetched at build time from the official release and verified
  before bundling; we never use binaries of unknown origin.
- Corresponding source is available upstream at
  https://github.com/official-stockfish/Stockfish (GPL requirement satisfied by
  pointing to the unmodified official source for the pinned tag).

## Opening data

Opening recognition uses the CC0-1.0 **lichess-org/chess-openings** dataset
(public domain). No license obligation, attribution kept anyway in `LICENSES.md`.

## Third-party libraries

MIT/Apache/BSD components (React, Tauri, Radix, Recharts, Tailwind, Zustand,
chess.js, rusqlite). Their notices are retained; see `LICENSES.md`.

## Original assets

Icons, brand mark, piece set and palettes are original. No Chess.com or other
third-party brand assets, logos or artwork are copied or imitated.

## User data

Never redistributed, never committed.
