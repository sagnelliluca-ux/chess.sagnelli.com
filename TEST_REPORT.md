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

## Hitos siguientes
Pendientes. Cada uno añadirá su sección con comandos y resultados antes de
marcarse como completado en `STATUS.md`.
