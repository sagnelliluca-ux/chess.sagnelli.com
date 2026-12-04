# Chess Sagnelli

Plataforma de ajedrez de **escritorio, local y offline** con **Stockfish** como
motor central, bots configurables por **ELO exacto (100–3200)**, **Game Review**
con Expected Points y clasificación de jugadas, precisión, estadísticas y
entrenamiento personalizado.

> Aplicación propia e independiente. No está afiliada a Chess.com ni a FIDE.
> Los niveles y clasificaciones son etiquetas de la aplicación, no titulaciones
> oficiales.

## Stack

| Capa | Tecnología |
|------|-----------|
| UI | React 18 · TypeScript (strict) · Vite · Tailwind · Radix · Recharts |
| Escritorio | Tauri 2 · Rust |
| Ajedrez | `chess.js` (reglas) · Stockfish (motor, UCI) |
| Persistencia | SQLite (rusqlite, migraciones versionadas) |
| Pruebas | Vitest · Rust unit/integration · Playwright |

## Arquitectura en una frase

El frontend (React/TS) dibuja y orquesta; Rust gestiona el ciclo de vida de
Stockfish, la comunicación UCI y SQLite; `chess.js` es la **única fuente de
verdad** de las reglas. Dos perfiles de motor independientes: **play** (fuerza
limitada por ELO) y **analysis** (máxima fuerza). Todo funciona **sin conexión**.

Ver [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Desarrollo

Requisitos: Node ≥ 20, Rust ≥ 1.77, y en Linux las dependencias de WebKitGTK
(`libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, `librsvg2-dev`,
`libayatana-appindicator3-dev`). Stockfish debe estar disponible (en desarrollo
se localiza en el PATH o `/usr/games/stockfish`; en distribución se empaqueta).

```bash
npm install
npm run dev          # servidor Vite
npm run tauri dev    # app de escritorio (requiere las libs del sistema)
```

### Calidad

```bash
npm run typecheck    # tsc --noEmit
npm run lint         # eslint (0 warnings)
npm run test         # vitest (dominio + servicios)
npm run e2e          # playwright (build web)
```

```bash
cd src-tauri
cargo test           # unidad + integración (incl. Stockfish si está presente)
cargo fmt --check
```

### Build de escritorio / instalador

```bash
npm run tauri build  # genera binarios + instaladores del SO anfitrión
```

El instalador de Windows (NSIS/MSI) se construye en CI sobre `windows-latest`
(ver [`docs/TESTING.md`](docs/TESTING.md) y el flujo de release).

## Estado

Desarrollo por hitos. El estado real y verificado de cada funcionalidad está en
[`STATUS.md`](STATUS.md); los resultados de pruebas en
[`TEST_REPORT.md`](TEST_REPORT.md).

## Licencia

GPL-3.0-or-later. Se redistribuye el binario oficial de Stockfish (GPL-3.0) sin
modificar; ver [`LICENSES.md`](LICENSES.md) y [`docs/LICENSING.md`](docs/LICENSING.md).
