# Stockfish engine resources

The Stockfish executable is **not committed to the repository**. It is fetched
at build time from the official Stockfish release and its SHA-256 is verified
against `stockfish.lock.json` before bundling. See `docs/ENGINE_INTEGRATION.md`
and `docs/LICENSING.md`.

## Why it is not in git

- Stockfish is licensed GPL-3.0; we redistribute the official binary unmodified
  and record its exact version + hash for reproducibility and license
  compliance (this project is also GPL-3.0).
- Binaries are large and platform-specific; keeping them out of git keeps the
  repository lean and avoids committing opaque blobs.

## Expected files at bundle time (per platform)

| Platform | File                              |
|----------|-----------------------------------|
| Windows  | `stockfish-windows-x86-64-avx2.exe` (+ generic `stockfish-windows-x86-64.exe` fallback) |
| Linux    | `stockfish-ubuntu-x86-64-avx2`    |
| macOS    | `stockfish-macos-x86-64` / `stockfish-macos-m1-apple-silicon` |

NNUE network files are embedded in modern official Stockfish builds, so no
separate `.nnue` download is required for the default build.

## Local development

For `cargo test` and local `tauri dev`, the engine is located at runtime by the
engine manager, which also searches the system (`stockfish` on PATH,
`/usr/games/stockfish`). On this dev machine Stockfish 16 is installed via apt.

## Fetching for a release build

The release CI workflow runs `scripts/fetch-stockfish.mjs`, which downloads the
pinned version, verifies the hash and places the binary here before
`tauri build`.
