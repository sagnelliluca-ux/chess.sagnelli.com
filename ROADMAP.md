# ROADMAP

## Visión

Un producto de ajedrez de escritorio de calidad comercial: experiencia inspirada
en Chess.com pero con identidad y código propios, Stockfish real como motor,
bots por ELO exacto, análisis profundo, Game Review, estadísticas y
entrenamiento adaptativo. Local, offline, instalable en Windows.

## Prioridades de alcance

- **P0 — Esencial**: app, tablero, Stockfish, bot, ELO, Game Review, SQLite, ejecutable.
- **P1 — Profesional**: Expected Points, clasificaciones, precisión, estadísticas, PGN, variantes, perfil.
- **P2 — Avanzado**: entrenamiento personalizado, calibración extensa, análisis avanzado, métricas históricas, refinamiento visual.

La regla es: una versión P0 completa y estable antes de ampliar a P1/P2.

## Hitos

| Hito | Contenido | Estado |
|------|-----------|--------|
| 0 | Auditoría del entorno | ✅ Completado |
| 1 | Fundación: scaffold, design system, navegación, Tauri, SQLite, logging | ✅ Completado |
| 2 | Tablero y reglas (chess.js), relojes, historial, fin de partida, 2 jugadores | ✅ Completado |
| 3 | Stockfish: UCI, Engine Manager, partida a máxima fuerza (corte vertical) | ✅ Completado |
| 4 | Selector de ELO, controlador de fuerza, estilos, calibración | ✅ Completado |
| 5 | Partidas: presets de tiempo, autosave, biblioteca, PGN, FEN | ✅ Completado |
| 6 | Game Review: EP, clasificación, precisión, gráfica, variantes + Análisis en vivo | ✅ Completado |
| 7 | Perfil y estadísticas: Glicko-2, dashboard, debilidades | ✅ Completado |
| 8 | Entrenamiento: generación desde errores, resolución, adaptación | ✅ Completado |
| 9 | Productización: ajustes, iconos, instalador, bundling de Stockfish, offline | ✅ Completado (instalador verificado en CI/usuario) |
| 10 | Control de calidad: suite completa de pruebas | ✅ Completado |
| 11 | GitHub y entrega: repo privado, CI/CD, instalador de Windows | ✅ Completado (CI + release; instalador Windows se construye en CI/usuario) |

El detalle operativo y el estado verificado viven en `STATUS.md`.
