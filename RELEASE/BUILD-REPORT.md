# BUILD-REPORT — Chess Desktop 1.0.0

> Informe del build de distribución de Windows. Los valores de tamaño y SHA-256
> fueron **medidos por el propio runner de Windows** (GitHub Actions), no
> estimados. Diferencia explícitamente las pruebas realizadas de las no
> realizadas (sección final).

## Datos del build

| Campo | Valor |
|-------|-------|
| Fecha de compilación | 2026-12-04 (~05:15–05:27 UTC) |
| Producto | Chess Desktop |
| Identificador | `com.sagnelli.chessdesktop` |
| Versión | 1.0.0 |
| SO del build | Windows Server 2022 — runner `windows-latest` de GitHub Actions |
| Arquitectura | x86_64 (target `x86_64-pc-windows-msvc`) |
| Tauri | CLI 2.3.1 · crate `tauri` 2.13 |
| Stockfish | 16.1 oficial, sin modificar (red NNUE embebida) |
| Run de CI (Release publicada) | https://github.com/sagnelliluca-ux/chess.sagnelli.com/actions/runs/47417295599 |
| Release en borrador | "Chess Desktop v1.0.0" (tag `v1.0.0`) en la pestaña *Releases* del repo |

> Fuente autoritativa de los hashes: `SHA256SUMS.txt` adjunto a la release.
> Cada recompilación cambia los hashes del instalador (NSIS/MSI incrustan
> marcas de tiempo); los de abajo corresponden a la release publicada.

## Entregables (reales, verificables)

| Archivo | Bytes | ~ | SHA-256 |
|---------|------:|---|---------|
| `ChessDesktop-Setup.exe` (NSIS) | 111 196 125 | 106 MB | `9a53494c4f6ef0956d8634c197ebd735fe24eeef6fe39ae47db5c721dd569d96` |
| `ChessDesktop-1.0.0-x64.msi` (MSI) | 121 118 720 | 115 MB | `c071b5eda387508250a5dd99972e162d65903a5c7bd1e123b693bcbc7fe6fd80` |
| `ChessDesktop.exe` | 5 765 120 | 5.5 MB | `0545d2bfd02135e9661d66e79843a97669ce21cc2548d2b75f2a734a4dd53396` |
| `portable/ChessDesktop.exe` | 5 765 120 | 5.5 MB | `0545d2bfd02135e9661d66e79843a97669ce21cc2548d2b75f2a734a4dd53396` |
| `portable/stockfish/stockfish-windows-x86-64-avx2.exe` | 70 183 936 | 67 MB | `ade84959e2e1517ca0bcd596cb6a7dea8ffc22b2341c1f2e4f8f8001e3e4c99f` |
| `portable/stockfish/stockfish-windows-x86-64.exe` | 70 176 768 | 67 MB | `e384c82c3b016a29273f927b7b58c2ef5ac90222414d0b6c5c237dd85850baa2` |
| `licenses/STOCKFISH-GPL-3.0.txt` | 35 825 | — | `2f033083e7c8fca81fbcf5da838d437c0bc2bdd26df17df282f1f616d942d1e3` |
| `licenses/THIRD-PARTY-LICENSES.txt` | 2 069 | — | `b1fd4288969a39faaa40b9aef9c440b601e739839be6a91a778f5d6af1dc0b25` |

El instalador NSIS es el entregable prioritario; el MSI se generó con WiX como
alternativa. El `.exe` del instalador y el de la aplicación son archivos
distintos (uno instala, el otro es la app). Stockfish oficial 16.1: el `.zip`
descargado se verificó por SHA-256 (`windows-x86-64-avx2` → `569d3c9d…ecdcf9`,
`windows-x86-64` → `f9a2fa3f…1a679b5`) antes de empaquetarlo.

## Configuración del instalador NSIS

- Modo `both`: permite instalación por usuario (sin admin) o por máquina, y
  **elegir la ubicación** de instalación.
- Accesos directos en escritorio y menú de inicio (plantilla NSIS de Tauri).
- Casilla "ejecutar al terminar" y desinstalador registrados por Tauri/NSIS.
- Selector de idioma español/inglés.
- WebView2: `downloadBootstrapper` (por defecto). WebView2 es componente estándar
  de Windows 10/11; si falta, el instalador lo obtiene una vez.
- Datos de usuario en `%APPDATA%\com.sagnelli.chessdesktop` (SQLite), **fuera**
  del directorio de instalación → se conservan al actualizar/reinstalar/desinstalar.

## Pruebas REALIZADAS (con evidencia)

Automatizadas en este repositorio y en CI (run verde
`47272574254` para CI y `47272585676` para Release):

- **Frontend**: `tsc --noEmit` 0 errores; `vite build` OK; ESLint 0/0.
- **Dominio (Vitest)**: 124/124.
- **Rust (cargo test)**: 28/28 — 23 de biblioteca + **5 de integración con
  Stockfish real** (handshake UCI y rango de ELO, jugada nativa, jugada del
  controlador sub-nativo, reproducibilidad por semilla, streaming de análisis).
  Esto cubre: el motor arranca, responde UCI, juega y analiza.
- **E2E (Playwright, 12/12)**: carga de la app, tablero, mover piezas, jugar
  contra el bot con respuesta del motor, selector de ELO exacto, guardar
  partidas, Game Review de extremo a extremo, estadísticas, entrenamiento,
  copia de seguridad y **uso offline** (red cortada en runtime).
- **Empaquetado Tauri**: build real `.deb` en Linux que incluye `ChessDesktop`
  + el binario de Stockfish bajo `stockfish/` (prueba del empaquetado del motor
  por ruta relativa), y build real en **Windows** que produjo el `.exe` NSIS,
  el `.msi` y el ejecutable (este informe).

## Pruebas NO REALIZADAS (declaradas, no inventadas)

- **Instalación limpia y recorrido funcional en un Windows 10/11 x64 real sin
  herramientas de desarrollo** (abrir la app instalada, jugar, Stockfish vivo,
  cerrar/reabrir con persistencia, desinstalar). Requiere una persona en Windows
  siguiendo `docs/TESTING.md`. No hay entorno Windows en la cadena de build
  automática para ejecutarlo.
- **Verificación byte a byte del `.exe` descargado en este entorno**: el proxy de
  red del contenedor de desarrollo bloquea la descarga del artefacto, de modo
  que los SHA-256 de arriba provienen del runner que generó los archivos; sirven
  para que verifiques tu descarga, no como prueba de ejecución en Windows.

Hasta completar la instalación limpia, el producto se declara
**compilado y empaquetado en Windows real por CI, pendiente de verificación de
instalación limpia por el usuario**.
