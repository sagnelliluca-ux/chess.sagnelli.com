# STATUS

Estado honesto por funcionalidad. Categorías:

- **Implementado y probado** — hay código y una prueba automatizada que lo verifica.
- **Implementado** — hay código; aún sin prueba automatizada que lo cubra.
- **Pendiente** — no empezado.
- **Bloqueado** — no se puede completar en este entorno (se indica la razón).

_Última actualización: Hito 1._

## Hito 0 — Auditoría del entorno · Implementado y probado
- SO Ubuntu 24.04 x86_64, 4 CPU, 15 GiB RAM.
- Node 22, Rust 1.97, Tauri CLI vía npm, Stockfish 16 en `/usr/games/stockfish`.
- `UCI_Elo` nativo del build instalado: **1320–3190**; `Skill Level` 0–20; `UCI_ShowWDL` disponible.
- Dependencias WebKitGTK instaladas.
- Cuenta GitHub autenticada: `sagnelliluca-ux`.

## Hito 1 — Fundación · Implementado y probado
- Scaffold Vite + React 18 + TS strict + Tailwind. **Probado**: `tsc --noEmit`, `vite build`, `eslint` (0 warnings).
- Design system (tokens claro/oscuro, Button, Input, Card, Slider, Modal, Tooltip, Toast, Badge, Switch, Select, Segmented, Spinner/EmptyState, iconos SVG propios).
- Navegación de 7 secciones (HashRouter) + layout + sidebar colapsable + tema claro/oscuro persistido.
- i18n español por defecto, arquitectura lista para inglés.
- Backend Tauri 2 + Rust: estado gestionado, comandos tipados de perfil/ajustes/partidas, logging (`tracing`).
- SQLite (rusqlite bundled) con esquema normalizado completo (11 tablas + caché) y migraciones versionadas por `user_version`. **Probado**: migraciones, seed, CRUD de partidas, estadísticas, merge de ajustes, borrado en cascada (7 tests Rust).
- Motor de reserva para navegador (negamax + PST, selección por ELO con semilla). **Probado**: 4 tests Vitest (legalidad, determinismo, orden por score, mate en 1).
- Arranque de la app verificado headless (xvfb): abre ventana, crea la base de datos y aplica la migración 1.
- Página de Ajustes funcional (tema, idioma, tablero, presupuesto de motor) conectada a la persistencia.

## Hito 2 — Tablero y reglas · Pendiente
## Hito 3 — Stockfish · Pendiente
## Hito 4 — ELO · Pendiente
## Hito 5 — Partidas / PGN / FEN · Pendiente
## Hito 6 — Game Review · Pendiente
## Hito 7 — Perfil y estadísticas · Pendiente
## Hito 8 — Entrenamiento · Pendiente
## Hito 9 — Productización · Pendiente
## Hito 10 — QA · Pendiente
## Hito 11 — GitHub y entrega · Parcial
- Repositorio privado `sagnelliluca-ux/chess.sagnelli.com`: ver sección de entrega.
- CI/CD e instalador de Windows: pendientes.

## Bloqueos conocidos
- **Instalador de Windows / prueba de instalación limpia**: este contenedor es Linux; el `.exe`/`.msi` se construye en CI (`windows-latest`). La verificación de instalación limpia en un Windows sin herramientas de desarrollo (§59, §75 pasos 1–2 y 26–30) debe realizarla el usuario siguiendo `docs/TESTING.md`. Hasta entonces el instalador se declara *implementado, no verificado en Windows real*.
- **Descarga directa de releases de GitHub** (binario oficial de Stockfish) está restringida por el proxy de red de este entorno; la obtención con verificación de hash se realiza en CI.
