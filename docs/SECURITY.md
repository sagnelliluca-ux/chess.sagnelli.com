# Security & Privacy

## Principle of least privilege

- **Tauri capabilities** (`src-tauri/capabilities/default.json`) grant only what
  the app uses: core window/app plus the file dialog for PGN import/export. No
  shell plugin, no arbitrary filesystem, no HTTP plugin.
- **CSP** is strict (`tauri.conf.json`): `default-src 'self'`, no remote scripts,
  `object-src 'none'`, `frame-ancestors 'none'`. No remote origins are allowed.

## No arbitrary command execution

- The frontend can never ask the backend to run an arbitrary path or command.
- The Stockfish executable is located through **controlled paths** only (bundled
  resource dir; on dev machines, PATH / `/usr/games/stockfish`), and its
  integrity is checked by SHA-256 before use in a release build.
- No `eval` or dynamic code execution anywhere.

## Input validation

- ELO is validated and clamped to `[100, 3200]` on both sides.
- PGN/FEN imports are parsed and validated (via chess.js) before use; invalid
  files are rejected with a clear error, never partially applied.
- Command inputs are typed and validated in Rust before touching the database.

## Database safety

- All SQL uses parameterized statements (rusqlite `params!`), so no SQL
  injection. File paths for the DB are derived from the OS app-data dir, not
  from user input.

## Process safety

- Engine processes are owned by the manager, time-limited and cancellable, and
  all child processes are terminated on app exit (no orphaned Stockfish).

## Privacy (defaults)

- Data stays local. No telemetry, no game upload, no credentials, no online
  account, no network needed to analyze.
- Personal games and the database are git-ignored and never distributed.
- Export/backup of the user's data is provided for their own control.
