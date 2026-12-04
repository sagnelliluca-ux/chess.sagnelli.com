# CHANGELOG

Formato basado en [Keep a Changelog](https://keepachangelog.com/). Versionado
semántico.

## [Unreleased]

### Added — Hito 11 (GitHub y entrega)
- Flujo de CI (`.github/workflows/ci.yml`) en `push`/`pull_request` sobre `main`:
  trabajo **frontend** (typecheck, lint, Vitest, build), **e2e** (Playwright con
  Chromium, sube el informe si falla) y **rust** (deps de Tauri + Stockfish de
  apt, `cargo fmt --check`, `cargo clippy -D warnings`, `cargo test`). Usa
  `npm ci` y cancela ejecuciones superadas del mismo ref.
- Flujo de Release (`.github/workflows/release.yml`) en tags `v*` o manual:
  matriz windows-latest (NSIS + MSI) y ubuntu-latest (deb + AppImage), que
  descarga y verifica Stockfish por SHA-256 (`fetch-stockfish.mjs`, con fallback
  genérico en Windows), construye con `tauri-action` creando una release en
  borrador y sube los instaladores como artefactos.
- Ambos workflows validados sintácticamente aquí; las ejecuciones reales corren
  en GitHub Actions. La construcción/instalación limpia del instalador de
  Windows sigue siendo paso de CI/usuario (`docs/TESTING.md`).

### Changed — Hito 10 (Control de calidad)
- Suite completa verde de extremo a extremo: 124 Vitest, 28 cargo (23 lib + 5 de
  integración con Stockfish real), 12 Playwright E2E.
- Limpieza estática: ESLint 0/0, clippy 0 warnings (anotado el mapeador UCI que
  no es FromStr), cargo fmt limpio.
- Build de producción dividido en chunks (react/charts/chess/app) para eliminar
  el aviso de tamaño de bundle.

### Added — Hito 9 (Productización)
- Copia de seguridad: módulo puro de (de)serialización JSON y exportar/importar
  todos los datos desde Ajustes (perfil, ajustes, partidas, historial de rating
  y ejercicios; los análisis se recalculan con Game Review). Las partidas
  importadas reciben ids nuevos remapeados sobre los ejercicios.
- Tarjeta de Almacenamiento en Ajustes con exportar/importar y versión de la app.
- `scripts/fetch-stockfish.mjs`: descarga el Stockfish fijado, verifica/registra
  su SHA-256 contra `stockfish.lock.json` y coloca el binario para el empaquetado.
- Configuración de instalador en `tauri.conf.json` (NSIS/MSI/deb/appimage, icono,
  editor, selector de idioma NSIS) y empaquetado de recursos de Stockfish.
- 5 tests Vitest de copia de seguridad; E2E de offline (app usable con la red
  cortada) y de exportación de copia desde Ajustes.

### Added — Hito 8 (Entrenamiento)
- Generador de ejercicios a partir de errores reales del jugador en partidas
  analizadas (solución = PV del motor); tema derivado con chess.js/SEE
  (mate/táctica/jaque/final/posicional) y dificultad heurística.
- Programador de repetición espaciada (derivado de SM-2) y selector adaptativo
  offline (pendientes + temas débiles + favoritos). Módulos puros y probados.
- Persistencia en training_exercises + training_attempts: save_exercises (con
  deduplicación), list_exercises, set_exercise_favorite, record_attempt
  (Rust + mock del navegador).
- Página de Entrenamiento: generar, resolver en el tablero, pistas en dos
  niveles, revelar solución, favorito y autovaloración que programa la siguiente
  aparición, con avance automático y contador de pendientes.
- 14 tests Vitest de dominio, 1 test Rust de persistencia y 1 E2E del flujo de
  entrenamiento.

### Added — Hito 7 (Perfil y estadísticas)
- Rating Glicko-2 propio (implementación completa del paper de Glickman, escala
  interna y solucionador de volatilidad), documentado como rating interno de la
  app. El rating se actualiza al terminar una partida contra un bot y se guarda
  un punto en el historial.
- Persistencia de análisis en `analysis_runs` + `move_analyses`: la Game Review
  guarda el análisis completo por jugada (clasificación, EP, precisión, mejor
  jugada, PV) uniendo el contexto de `game_moves` (color/SAN/FEN). Comandos
  `save_review`/`get_review`/`list_reviews` (Rust + mock del navegador).
- Agregador de estadísticas puro: totales/W-L-T, rachas, desglose por color,
  tiempo y ELO del rival, actividad mensual, tendencia de precisión, aperturas,
  perfil de clasificación, rendimiento por fase y puntos débiles con umbral
  mínimo de muestra.
- Panel de estadísticas con gráficas Recharts (evolución del rating, actividad
  mensual, precisión), tarjetas por categoría y puntos débiles.
- 14 tests Vitest nuevos (6 Glicko-2 + 8 agregador), 1 test Rust de persistencia
  de review y 1 E2E del panel de estadísticas.

### Added — Hito 6 (Game Review y Análisis)
- Modelo de Expected Points propio (logístico cp→probabilidad dependiente del
  rating, con WDL cuando el motor lo reporta y mates a 1/0), clasificador por
  umbrales de pérdida de EP con prioridades, precisión por jugada y agregada, y
  verificación de sacrificio por SEE con chess.js. Módulos puros y testeados.
- Orquestador de Game Review: evaluación por jugada con MultiPV, EP antes/después,
  libro de aperturas, detección de "única jugada buena" y de error del rival,
  con progreso y cancelación cooperativa.
- Página Game Review: selector de partidas, barra de progreso/cancelar, tablero
  con flecha coloreada por clasificación, gráfica de evaluación Recharts clicable,
  lista de jugadas coloreada, detalle por jugada, resumen de precisión por bando,
  explorador de variantes que no altera la partida y navegación con teclado;
  persiste precisión y marca de analizada en la partida.
- Página de Análisis en vivo: MultiPV en streaming, iniciar/detener, barra de
  evaluación, líneas PV con SAN clicables, cargar FEN y explorar en el tablero.
- El motor de reserva del navegador se limita en profundidad (review ≤4,
  análisis ≤8) y la UI avisa de que escritorio usa Stockfish real.
- 24 tests de dominio (EP/clasificación/precisión/SEE) + 2 del orquestador y
  2 E2E nuevos (Game Review de extremo a extremo y Análisis en vivo).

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
