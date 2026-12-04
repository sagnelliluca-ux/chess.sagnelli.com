# CHANGELOG

Formato basado en [Keep a Changelog](https://keepachangelog.com/). Versionado
semántico.

## [Unreleased]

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
