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

## Hitos siguientes
Pendientes. Cada uno añadirá su sección con comandos y resultados antes de
marcarse como completado en `STATUS.md`.
