# TEST_REPORT

Registro de pruebas ejecutadas, con comandos y resultados reales. Se actualiza
en cada hito. No se marca una funcionalidad como probada sin evidencia aquí.

## Hito 1 — Fundación

Entorno: Ubuntu 24.04, Node 22.23.5, Rust 1.97.0.

### Frontend

| Comando | Resultado |
|---------|-----------|
| `npx tsc --noEmit` | ✅ 0 errores |
| `npx vite build` | ✅ build OK (149 módulos) |
| `npx eslint . --max-warnings 0` | ✅ 0 errores, 0 warnings |
| `npx vitest run src/services/mock/mockEngine.test.ts` | ✅ 4/4 |

Detalle Vitest (motor de reserva del navegador):
- devuelve mejores jugadas legales desde la posición inicial ✓
- es determinista con semilla y ELO fijos ✓
- ordena las líneas de análisis por puntuación (mejor primero) ✓
- encuentra el mate en 1 (mate del pasillo) como jugada principal ✓

### Backend (Rust)

| Comando | Resultado |
|---------|-----------|
| `cargo build` | ✅ compila (debug) |
| `cargo test` | ✅ 7/7 |
| `cargo fmt --check` | ✅ sin diferencias |

Detalle `cargo test`:
- `database::tests::migrations_bring_schema_to_latest_version` ✓
- `database::tests::seed_creates_default_profile_and_settings` ✓
- `database::tests::iso_timestamp_has_expected_shape` ✓
- `database::repo::tests::save_and_load_game_roundtrips` ✓
- `database::repo::tests::stats_count_wins_and_streaks` ✓
- `database::repo::tests::settings_patch_merges` ✓
- `database::repo::tests::delete_game_removes_moves` ✓

### Arranque de la aplicación (humo, headless)

Comando: lanzamiento del binario `chess-sagnelli` bajo `xvfb-run`, con el
frontend servido por `vite preview` en el puerto 1420.

Resultado ✅:
```
INFO opening database at .../com.sagnelli.chess/chess-sagnelli.db
INFO applied migration 1
```
La base de datos (`.db`, `.db-wal`, `.db-shm`) se crea correctamente; la ventana
inicializa (WebKitGTK bajo software rendering).

## Hito 2 — Tablero y reglas

### Frontend

| Comando | Resultado |
|---------|-----------|
| `npx tsc --noEmit` | ✅ 0 errores |
| `npx vite build` | ✅ build OK |
| `npx eslint . --max-warnings 0` | ✅ 0/0 |
| `npx vitest run` | ✅ 41/41 |

Vitest por archivo:
- `ChessGame.test.ts` — 14 (reglas: enroque, al paso, promoción, jaque, mate, ahogado, material, PGN, undo, FEN)
- `clock.test.ts` — 7 (cuenta atrás, incremento, bandera, pausa, formato)
- `geometry.test.ts` — 4 (orientación, color de casilla, parser FEN)
- `strength.test.ts` — 8 (clamp/validación, nativo vs controlador, 1327/1873 exactos)
- `openings.test.ts` — 4 (siciliana, Ruy/Berlín por especificidad, peón dama)
- `mockEngine.test.ts` — 4

### E2E (Playwright, build web + backend simulado)

Navegador: Chromium preinstalado (`/opt/pw-browsers/chromium-1243`).

| Prueba | Resultado |
|--------|-----------|
| la app carga y muestra la configuración de Juego | ✅ |
| el campo numérico de ELO y el slider se sincronizan | ✅ |
| el ELO exacto no se redondea a los pasos de 50 (1327) | ✅ |
| iniciar partida, jugar una jugada, el bot responde | ✅ |

`4 passed (2.3s)`. Captura de la partida en curso revisada: tablero, piezas
propias, lista de jugadas y apertura detectada se renderizan correctamente.

## Hito 3 — Stockfish (integración UCI)

Entorno: Ubuntu 24.04, Rust 1.97.0, Stockfish 16 en `/usr/games/stockfish`.
Rango nativo confirmado por handshake real: `id name Stockfish 16`,
`UCI_Elo min 1320 max 3190`, `UCI_LimitStrength`, `UCI_ShowWDL`.

### Rust

| Comando | Resultado |
|---------|-----------|
| `cargo check --all-targets` | ✅ 0 errores, 0 warnings |
| `cargo test` | ✅ 26/26 (21 unitarios + 5 integración) |

Unitarios nuevos:
- `uci::tests` — 9 (option con rango, check, combo con var, nombre con espacios, info cp+pv, info mate+wdl, ignora `info string`, bestmove con ponder, bestmove `(none)`)
- `engine::strength::tests` — 5 (mate→1/0, posición igualada→0.5, presupuesto estricto fuerza la mejor jugada en 50 semillas, presupuesto laxo desvía, reproducibilidad por semilla)

Integración con Stockfish real (`tests/engine_integration.rs`, se saltan con
aviso si el binario no está):
- handshake reporta identidad y rango de ELO (`1320–3190`), SHA-256 de 64 hex ✓
- se produce jugada con ELO nativo (`mode == "native"`) ✓
- se produce jugada con controlador propio sub-nativo, con líneas MultiPV (`mode == "controller"`) ✓
- reproducibilidad: mismo FEN + semilla + profundidad en motor en frío → misma jugada ✓
- el análisis transmite líneas `info` (>0) y devuelve PV + mejor jugada ✓

`test result: ok. 21 passed` y `test result: ok. 5 passed` (2.29 s).

### Frontend (tras cablear los comandos reales)

| Comando | Resultado |
|---------|-----------|
| `npm run typecheck` | ✅ 0 errores |
| `npm run lint` | ✅ 0/0 |
| `npm run test` | ✅ 41/41 |
| `npm run build` | ✅ build OK (170 módulos) |
| `PW_CHROMIUM_PATH=… npm run e2e` | ✅ 4/4 (7.4 s) |

`engineService` quedó alineado con los comandos Rust (`engine_init`,
`engine_play`, `engine_analyze`, `engine_stop_play`, `engine_stop_analysis`) y
transporta los parámetros del controlador; `gameStore` toma el rango de ELO del
`EngineInfo` real. La ruta de navegador (motor de reserva) permanece intacta y
cubierta por los E2E.

## Hito 4 — ELO, estilos y calibración

### Frontend

| Comando | Resultado |
|---------|-----------|
| `npm run typecheck` | ✅ 0 errores |
| `npm run lint` | ✅ 0/0 |
| `npm run test` | ✅ 52/52 |

Vitest nuevos (`styleSelect.test.ts`, 11):
- EP: 0 cp→0.5, monotonía, mate→1/0
- `styleMultiplier`: balanceado=1; agresivo premia capturas; posicional premia centro/desarrollo; defensivo premia enroque y penaliza paseo del rey; jugada ilegal→1 sin excepción
- `selectWithStyle`: **nunca** elige fuera del presupuesto de EP (cota de seguridad, 100 semillas); agresivo elige la captura en presupuesto más que el equilibrado (300 semillas); determinismo por semilla; sin candidatos→null

### Rust (binario de calibración)

| Comando | Resultado |
|---------|-----------|
| `cargo build --bin calibrate` | ✅ compila |
| `cargo test` | ✅ 26/26 (sin cambios, con la nueva dependencia `shakmaty`) |
| `cargo check --all-targets` | ✅ 0 warnings |

Ejecución de extremo a extremo (muestra pequeña de humo):
```
./target/debug/calibrate --target 900 --anchors 1600 --games 2 --max-plies 60 --movetime 80 --db <tmp>
→ game 1 vs 1600 (target white): 0.5
→ game 2 vs 1600 (target black): 0.5
→ target 900 → estimated 1600 ELO (95% CI 802..2398), score 0.50 over 2 games
→ wrote calibration row to <tmp>
```
Fila escrita en `elo_calibrations`: `(900, 'Stockfish 16', 2, 0.5, 1600, 802, 2398,
'muestra pequeña (2 partidas); estimación orientativa, no concluyente')`. Con 2
partidas el IC es amplísimo a propósito: una calibración concluyente requiere
cientos de partidas (ejecución larga, offline/CI).

## Hito 5 — Partidas / Biblioteca / PGN / FEN

| Comando | Resultado |
|---------|-----------|
| `npm run typecheck` | ✅ 0 errores |
| `npm run lint` | ✅ 0/0 |
| `npm run test` | ✅ 65/65 |
| `PW_CHROMIUM_PATH=… npm run e2e` | ✅ 6/6 |

Vitest nuevos:
- `pgn.test.ts` — 8 (línea principal; split multi-partida; comentarios + NAGs en el
  nodo correcto; variante recursiva adjunta al nodo correcto y línea principal intacta;
  `SetUp`/`FEN` con números de jugada correctos; `PgnError` en jugada ilegal;
  round-trip export→parse de comentarios y variantes; Seven Tag Roster emitido)
- `fen.test.ts` — 5 (posición inicial válida; vacío/basura/incompleto inválidos;
  FEN de medio juego válido; normalización de espacios; lado que mueve + número de jugada)

E2E nuevos (`library.spec.ts`, 2):
- la Biblioteca muestra el estado vacío antes de guardar partidas
- importar un PGN (vía `filechooser`) lo muestra en la lista y "Ver PGN" abre los movimientos

## Hitos siguientes
Pendientes. Cada uno añadirá su sección con comandos y resultados antes de
marcarse como completado en `STATUS.md`.
