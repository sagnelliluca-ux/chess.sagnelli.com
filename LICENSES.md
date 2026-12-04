# Licenses

## This project

**Chess Sagnelli** is licensed under **GPL-3.0-or-later** (see [`LICENSE`](LICENSE)).

The project is GPL because it redistributes the official **Stockfish** engine,
which is GPL-3.0. Bundling a GPL program and shipping the whole as one product
means the product is distributed under compatible GPL terms.

## Bundled / third-party components

| Component | License | Use |
|-----------|---------|-----|
| [Stockfish](https://github.com/official-stockfish/Stockfish) | GPL-3.0-only | Chess engine (bundled binary, unmodified). Version + SHA-256 recorded in `src-tauri/resources/stockfish/stockfish.lock.json`. |
| [chess.js](https://github.com/jhlywa/chess.js) | BSD-2-Clause | Rules / move generation / PGN / FEN (frontend). |
| [Tauri](https://github.com/tauri-apps/tauri) | MIT / Apache-2.0 | Desktop shell. |
| [React](https://github.com/facebook/react) | MIT | UI runtime. |
| [Radix UI](https://github.com/radix-ui/primitives) | MIT | Accessible primitives. |
| [Recharts](https://github.com/recharts/recharts) | MIT | Charts. |
| [Tailwind CSS](https://github.com/tailwindlabs/tailwindcss) | MIT | Styling. |
| [Zustand](https://github.com/pmndrs/zustand) | MIT | State management. |
| [rusqlite](https://github.com/rusqlite/rusqlite) + SQLite | MIT / Public Domain | Local database. |

A machine-readable manifest with pinned versions is produced from the lockfiles
(`package-lock.json`, `src-tauri/Cargo.lock`).

## Opening book / ECO data

Opening recognition (milestone 6) uses the **lichess-org/chess-openings** dataset
(CC0-1.0, public domain), embedded in the app. Attribution is retained here even
though CC0 does not require it.

## Assets

All icons, the brand mark, the piece set and color palettes are **original** to
this project. No third-party brand assets, logos or proprietary artwork are
used or imitated.

## What we do NOT redistribute

Personal data, saved games and the user's local database are never committed to
the repository and are not part of any distribution.
