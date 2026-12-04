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

## Hito 6 — Game Review + Análisis

| Comando | Resultado |
|---------|-----------|
| `npm run typecheck` | ✅ 0 errores |
| `npm run lint` | ✅ 0/0 |
| `npm run test` | ✅ 91/91 |
| `PW_CHROMIUM_PATH=… npm run e2e` | ✅ 8/8 |

Vitest nuevos (dominio de review, sobre fixtures y el motor de reserva):
- `review.test.ts` — 18 (Expected Points: perspectiva del que mueve, WDL vs cp,
  mates a 1/0, pendiente por rating; clasificador: umbrales y prioridades, Teoría,
  Brillante con sacrificio, Genial por única jugada, Oportunidad perdida; precisión
  por jugada y agregada)
- `see.test.ts` — 6 (balance material de capturas legales vía chess.js, detección
  de sacrificio neto, no-sacrificio en captura igual o favorable)
- `reviewService.test.ts` — 2 (análisis de las 6 medias jugadas con resumen coherente
  y conteos por bando; cancelación cooperativa devuelve resultados parciales)

E2E nuevos (`review.spec.ts`, 2):
- Game Review de extremo a extremo: siembra una partida de 4 medias jugadas en el
  mock DB, el selector la lista, se ejecuta el análisis sobre el motor de reserva y
  aparece el resumen con precisión de ambos bandos y la lista de jugadas
- Análisis en vivo: iniciar el análisis de la posición inicial transmite al menos
  una línea PV del motor de reserva

Nota de honestidad: ambos recorridos E2E usan el **motor de reserva** del navegador
(negamax puro en JS), más débil y con profundidad limitada (review ≤4, análisis ≤8).
Verifican el cableado de la interfaz y del canal de análisis, no la fuerza del motor;
en escritorio la misma interfaz usa Stockfish real a la profundidad de Ajustes.

## Hito 7 — Perfil y estadísticas

| Comando | Resultado |
|---------|-----------|
| `npm run typecheck` | ✅ 0 errores |
| `npm run lint` | ✅ 0/0 |
| `npm run test` | ✅ 105/105 |
| `cargo test --lib` | ✅ 22/22 |
| `cargo check --all-targets` | ✅ 0 warnings |
| `PW_CHROMIUM_PATH=… npm run e2e` | ✅ 9/9 |

Vitest nuevos:
- `glicko2.test.ts` — 6 (ejemplo canónico del paper 1500/200 → 1464.06 / RD 151.52 /
  σ 0.05999; RD sube sin partidas; sube al ganar a más fuerte; baja al perder con más
  débil; tablas vs. igual apenas mueven; RD acotado tras 50 partidas)
- `aggregate.test.ts` — 8 (totales y colores desde la perspectiva humana; rachas en
  orden cronológico; buckets por tiempo/ELO y aperturas; precisión media solo del lado
  humano; clasificación y fases solo de jugadas humanas; debilidades silenciosas bajo
  umbral; imbalance de color y fragilidad en el final cuando hay muestra)

Cargo nuevos:
- `save_and_load_review_roundtrips_and_marks_game` — guarda un review en
  `analysis_runs` + `move_analyses`, lo recarga uniendo `game_moves` (color/SAN/FEN/PV),
  comprueba que la partida queda marcada como analizada con las precisiones y que
  aparece en `list_reviews`.

E2E nuevos (`statistics.spec.ts`, 1):
- el panel renderiza el récord agregado (3 partidas, 2 victorias), el rating Glicko-2
  y la apertura sembrada, en vez del estado vacío

Nota de honestidad: las fases se delimitan por número de jugada (heurística declarada,
no detección semántica de estructura); los puntos débiles son reglas con umbral mínimo
de muestra, no un modelo entrenado. El rating es Glicko-2 interno de la app, no FIDE.

## Hito 8 — Entrenamiento

| Comando | Resultado |
|---------|-----------|
| `npm run typecheck` | ✅ 0 errores |
| `npm run lint` | ✅ 0/0 |
| `npm run test` | ✅ 119/119 |
| `cargo test --lib` | ✅ 23/23 |
| `cargo check --all-targets` | ✅ 0 warnings |
| `PW_CHROMIUM_PATH=… npm run e2e` | ✅ 10/10 |

Vitest nuevos (`training.test.ts`, 14):
- Programador SRS — carta nueva siempre pendiente; "repetir" reinicia reps, deja
  pendiente al instante y baja la facilidad; "bien" crece el intervalo (1→3→8);
  "fácil" sube facilidad e intervalo; la facilidad no baja del suelo 1.3.
- Temas — mate en 1 → `mate`; captura ganadora → `tactic`; desarrollo tranquilo →
  `positional`; la dificultad sube con el tamaño del error y se recorta a ≤2600.
- Generación — solo errores humanos entrenables, con dedup por posición+jugada y
  salto de jugadas sin mejor jugada o sin posición.
- Selección — cuenta y devuelve solo pendientes; prioriza favoritos y temas
  débiles; si no hay pendientes ofrece la próxima más cercana.

Cargo nuevo:
- `exercises_save_dedupe_and_schedule` — guardar deduplica la misma posición,
  el favorito alterna y `record_attempt` registra el intento y aplica la
  programación (reps/intervalo/vencimiento).

E2E nuevo (`training.spec.ts`, 1):
- siembra una partida analizada con un error (mate no visto), genera el ejercicio,
  aparece la UI con el tema "Mate", revela la solución (mejor jugada + botones de
  valoración) y al valorarla la cola queda sin pendientes

Nota de honestidad: los ejercicios provienen de errores reales con la PV del motor;
tema y dificultad son heurísticas declaradas (chess.js/SEE) y la recomendación
adaptativa es un orden por reglas, no un modelo entrenado.

## Hito 9 — Productización

| Comando | Resultado |
|---------|-----------|
| `npm run typecheck` | ✅ 0 errores |
| `npm run lint` | ✅ 0/0 |
| `npm run test` | ✅ 124/124 |
| `node --check scripts/fetch-stockfish.mjs` | ✅ sintaxis OK |
| `node -e "JSON.parse(tauri.conf.json)"` | ✅ JSON válido |
| `PW_CHROMIUM_PATH=… npm run e2e` | ✅ 12/12 |

Vitest nuevos (`backup.test.ts`, 5):
- round-trip serialize→parse de una instantánea; rechazo de JSON inválido; rechazo de
  un documento que no es copia de Chess Sagnelli; rechazo de versión más reciente;
  rechazo de copia con una sección faltante.

E2E nuevos:
- `offline.spec.ts` — tras cargar la app se corta la red (`context.setOffline(true)`)
  y aun así se inicia una partida, se juega e4, responde el motor de reserva y se
  navega a Estadísticas; sin dependencia de red en tiempo de ejecución.
- `backup.spec.ts` — el botón "Exportar copia" de Ajustes descarga un `.json`.

No ejecutable en este contenedor (Linux; se hace en CI `windows-latest` / usuario):
- construcción del instalador NSIS/MSI y prueba de instalación limpia en Windows;
- descarga real de Stockfish (`scripts/fetch-stockfish.mjs`): el proxy de red bloquea
  las releases de GitHub, por lo que solo se verificó la sintaxis del script aquí.

## Hito 10 — Control de calidad (suite completa)

Ejecución consolidada en el contenedor Linux con Stockfish 16 real
(`/usr/games/stockfish`).

| Comando | Resultado |
|---------|-----------|
| `npm run typecheck` | ✅ 0 errores |
| `npm run lint` (eslint --max-warnings 0) | ✅ 0/0 |
| `npm run test` (Vitest) | ✅ 124/124 (16 archivos) |
| `cd src-tauri && cargo test` | ✅ 28/28 (23 lib + 5 integración con Stockfish real) |
| `cargo clippy --all-targets` | ✅ 0 warnings |
| `cargo fmt --check` | ✅ limpio |
| `npm run build` | ✅ build OK, dividido en chunks (mayor < 500 kB) |
| `PW_CHROMIUM_PATH=… npm run e2e` | ✅ 12/12 |

Detalle de integración Rust con Stockfish real (5):
- handshake reporta identidad y rango de `UCI_Elo` 1320–3190 + SHA-256;
- jugada con ELO nativo; jugada con el controlador sub-nativo (MultiPV);
- reproducibilidad por semilla (motor en frío); análisis que transmite `info`.

E2E (12): `play` (4), `library` (2), `review` (2), `statistics` (1),
`training` (1), `backup` (1), `offline` (1).

Limpiezas de este hito: se anotó el único aviso de clippy (mapeador UCI
`OptionKind::from_str`, infalible, no es `std::str::FromStr`); `cargo fmt`
aplicado; `vite.config.ts` divide los vendors (react/charts/chess) para eliminar
el aviso de tamaño de bundle.

No ejecutable aquí (CI/usuario): construcción del instalador Windows e
instalación limpia; descarga real de Stockfish (proxy bloquea releases de
GitHub). Smoke con `tauri-driver`/xvfb del binario real: refinamiento; la ruta de
Stockfish real ya está cubierta por los tests de integración Rust.

## Hito 11 — GitHub y entrega

Entorno: mismo contenedor Linux. Se añaden dos workflows de GitHub Actions; las
ejecuciones reales ocurren en GitHub, no aquí. Lo verificable en este entorno es
la validez de los YAML y que cada paso corresponde a comandos ya verdes (Hito 10).

| Comprobación | Resultado |
|--------------|-----------|
| Parseo YAML `ci.yml` (jobs `frontend`/`e2e`/`rust`) | ✅ parsea |
| Parseo YAML `release.yml` (job `build`, matriz win/linux) | ✅ parsea |
| `node --check scripts/fetch-stockfish.mjs` | ✅ sintaxis OK |
| `git status` (solo `.github/` sin seguir antes del commit) | ✅ limpio |

Contenido de los workflows (cada paso ya ejecutado y verde localmente en Hito 10):
- **ci.yml** — `frontend`: `npm ci` + `npm run typecheck`/`lint`/`test`/`build`.
  `e2e`: `npm ci` + `playwright install --with-deps chromium` + `npm run e2e`
  (sube `playwright-report/` si falla). `rust`: deps de Tauri + `stockfish` de
  apt, `cargo fmt --all --check`, `cargo clippy --all-targets -- -D warnings`,
  `cargo test` (integración contra `/usr/games/stockfish`).
- **release.yml** — tags `v*`/manual; matriz windows-latest (NSIS+MSI) y
  ubuntu-latest (deb+AppImage); `fetch-stockfish.mjs --platform … --write`
  (verifica SHA-256, fallback genérico en Windows); `tauri-action@v0` con
  `releaseDraft: true`; sube instaladores como artefactos.

No ejecutable aquí (CI/usuario): disparar los workflows en GitHub Actions;
construcción y prueba de instalación limpia del `.exe`/`.msi` en Windows real
(`docs/TESTING.md`); descarga real de Stockfish (el proxy bloquea las releases de
GitHub, por eso se hace en CI).

## Resultado global
Los 11 hitos están implementados, probados en este contenedor (124 Vitest,
28 cargo con Stockfish real, 12 Playwright E2E, lint/fmt/clippy limpios, build de
producción) y subidos al repositorio privado. Queda como paso del usuario la
instalación limpia en un Windows real siguiendo `docs/TESTING.md`.
