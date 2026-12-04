# CHANGELOG

Formato basado en [Keep a Changelog](https://keepachangelog.com/). Versionado
semántico.

## [Unreleased]

### Added — Hito 5 (Partidas, Biblioteca, PGN y FEN)
- Biblioteca de partidas: búsqueda por jugador/apertura, filtros (resultado,
  favoritas, analizadas), marcar favoritas, borrar con confirmación, ver PGN
  (con copiar) y exportar PGN.
- Módulo PGN puro: importación de archivos con múltiples partidas, comentarios,
  NAGs y variantes recursivas en un árbol de jugadas validado con chess.js;
  exportación con Seven Tag Roster, comentarios y variantes (round-trip).
- Módulo FEN: validación, normalización, lado que mueve y número de jugada;
  "Empezar desde una posición (FEN)" en la configuración de Juego con validación
  en vivo (reloj y primer movimiento del bot según el bando que mueve).
- IO de archivos portable (descarga Blob + selección de archivo) para import/export.
- Adaptadores GameRecord ↔ PGN con cabeceras completas.
- 13 tests Vitest nuevos (PGN + FEN) y 2 E2E de la Biblioteca.

### Added — Hito 4 (ELO, estilos y calibración)
- Los estilos de juego (agresivo/defensivo/posicional) ahora reordenan entre los
  candidatos reales del motor dentro de un presupuesto de pérdida de Expected
  Points, usando chess.js para la semántica de cada jugada; nunca hacen al bot
  más fuerte ni jugar un disparate. Selección pura y determinista en
  `domain/engine/styleSelect.ts` (+ modelo EP en `domain/engine/ep.ts`).
- `resolveStrength` incorpora `styleEpsilon` y pide MultiPV cuando hay estilo.
- Binario de calibración real (`cargo run --bin calibrate`): partidas ancladas
  objetivo-vs-`UCI_Elo` nativo con reglas de `shakmaty`, estimación de ELO
  efectivo con IC del 95% y escritura en la tabla `elo_calibrations`.
- 11 tests Vitest nuevos para estilos y EP.

### Added — Hito 3 (Integración de Stockfish por UCI)
- Parser UCI puro (`option`/`info`/`bestmove`) con tipos tipados, probado con
  9 tests unitarios.
- Proceso de motor asíncrono (tokio): handshake que lee el rango real de
  `UCI_Elo` anunciado por el build, `isready`/`readyok`, `go`/`stop` con límite
  de tiempo y periodo de gracia, `quit` y terminación de hijos al cerrar.
- Localización del binario por rutas controladas y verificación **SHA-256**.
- Controlador de fuerza propio para ELOs sub-nativos: selección entre
  candidatos MultiPV reales por softmax sobre pérdida de Expected Points, con
  tope de pérdida y PRNG con semilla (reproducible).
- Gestor de dos motores separados: `play` (mono-hilo, reproducible; nativo o
  controlador propio) y `analysis` (fuerza máxima con presupuesto CPU/RAM).
- Comandos Tauri `engine_init`/`engine_play`/`engine_analyze`/`engine_stop_play`/
  `engine_stop_analysis`, con descubrimiento perezoso del motor y streaming de
  `info` por el evento `analysis://info`.
- `engineService` del frontend cableado a los comandos reales (transportando los
  parámetros del controlador) y `gameStore` usando el rango de ELO real.
- 5 tests de integración Rust contra Stockfish 16 real (se saltan con aviso si
  no está instalado).

### Added — Hito 2 (Tablero y reglas)
- `ChessGame`, envoltura tipada sobre chess.js, como única fuente de verdad de
  las reglas; modelo de reloj con incremento Fischer; geometría del tablero.
- Juego de piezas SVG propio y cuatro temas de tablero.
- Componente de tablero con arrastrar y soltar + clic, movimientos legales,
  resaltados de última jugada y jaque, coordenadas, giro, promoción, flechas y
  animación por identidad de pieza.
- Pantalla de Juego completa: configuración (ELO exacto, estilo, color, control
  de tiempo con presets + personalizado), partida en vivo, relojes, material
  capturado, lista de movimientos navegable, detección de todos los finales,
  autoguardado en SQLite, reconocimiento de apertura y modo de dos jugadores.
- Selector de ELO sincronizado (slider + campo numérico exacto) y controlador
  de fuerza (mapeo ELO→parámetros).
- Pruebas E2E de la configuración y la partida (Playwright).

### Added — Hito 1 (Fundación)
- Scaffold del proyecto: Vite + React 18 + TypeScript estricto + Tailwind.
- Design system con tokens de color (temas claro/oscuro) y componentes
  reutilizables: Button, Input/Field, Card, Slider, Modal, Tooltip, Toast,
  Badge, Switch, Select, Segmented, Spinner/EmptyState e iconos SVG propios.
- Navegación de 7 secciones (Play, Analysis, Game Review, Training, Statistics,
  Library, Settings) con layout, sidebar colapsable y conmutador de tema.
- Internacionalización con español por defecto, preparada para inglés.
- Backend Tauri 2 (Rust): estado gestionado, comandos tipados de perfil,
  ajustes y partidas, logging con `tracing`, capabilities de mínimo privilegio y
  CSP estricta.
- Base de datos SQLite con esquema normalizado completo (usuarios, ajustes,
  partidas, movimientos, análisis, clasificaciones, perfiles de motor,
  calibraciones, ejercicios, intentos, historial de rating, caché de
  evaluación) y migraciones versionadas.
- Motor de reserva para el navegador (negamax + tablas de posición) que permite
  usar la app sin el shell de escritorio, claramente identificado como tal.
- Página de ajustes funcional conectada a la persistencia.
- Documentación inicial: arquitectura, design system, integración del motor,
  calibración de ELO, modelo de clasificación, modelo de datos, seguridad,
  licencias y pruebas.
