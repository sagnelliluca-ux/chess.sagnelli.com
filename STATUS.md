# STATUS

Estado honesto por funcionalidad. Categorías:

- **Implementado y probado** — hay código y una prueba automatizada que lo verifica.
- **Implementado** — hay código; aún sin prueba automatizada que lo cubra.
- **Pendiente** — no empezado.
- **Bloqueado** — no se puede completar en este entorno (se indica la razón).

_Última actualización: Hito 7._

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

## Hito 2 — Tablero y reglas · Implementado y probado
- `ChessGame`: envoltura tipada sobre chess.js, **única fuente de verdad** de las reglas. **Probado**: 14 tests (legalidad, enroque, captura al paso, promoción, jaque, mate, ahogado, material insuficiente, PGN round-trip, deshacer, validación FEN).
- Reloj de ajedrez puro con incremento Fischer y detección de bandera. **Probado**: 7 tests.
- Geometría del tablero + parser de FEN. **Probado**: 4 tests.
- Juego de piezas SVG **propio** (6×2), 4 temas de tablero.
- Componente `Board`: arrastrar y soltar + clic, movimientos legales resaltados, última jugada, jaque, coordenadas, orientación/giro, selector de promoción, flechas, animación de deslizamiento por identidad de pieza.
- Página de Juego completa: configuración (ELO, estilo, color, tiempo), partida en vivo, relojes, barras de jugador con material capturado, lista de movimientos navegable, detección de fin (mate/ahogado/repetición/50/material/tiempo/abandono/acuerdo), **autoguardado** en SQLite, reconocimiento de apertura, modo 2 jugadores local.
- Selector de ELO sincronizado (slider con marcas cada 50 + campo numérico exacto, cualquier entero 100–3200, sin redondeo).
- Controlador de fuerza (mapeo ELO→parámetros, nativo vs. controlador propio). **Probado**: 8 tests (incl. 1327 y 1873 exactos sin redondeo).
- **Probado E2E (Playwright)**: carga, sincronización slider↔campo, valor exacto sin redondeo, iniciar partida, jugar e4, respuesta del bot. 4/4.
- Nota: en el navegador el oponente es el motor de reserva; con Stockfish real llega en el Hito 3.

## Hito 3 — Stockfish · Implementado y probado
- **Parser UCI** (`uci/`): `option` (nombres con espacios, spin/check/combo/button/string, rangos), `info` (depth/seldepth/multipv/score cp/score mate/wdl/nodes/nps/time/pv, ignora `info string`), `bestmove` (con ponder y `(none)`). **Probado**: 9 tests Rust.
- **Proceso de motor** (`engine/process.rs`): E/S asíncrona UCI con tokio; stdin y el flujo de líneas de stdout se bloquean por separado para poder enviar `stop` durante una búsqueda; `kill_on_drop`; handshake `uci`→`uciok` que **lee el rango real de `UCI_Elo` anunciado** (no hard-coded), `UCI_LimitStrength` y `UCI_ShowWDL`; `isready`/`readyok`; `go`/`stop` con límite de tiempo y periodo de gracia ante bloqueo; `quit`.
- **Localización del binario** (`engine/locate.rs`): solo rutas controladas (recursos empaquetados → ubicaciones de sistema → PATH); el frontend nunca pasa una ruta arbitraria. **SHA-256** del ejecutable verificado y expuesto en el handshake.
- **Controlador de fuerza propio** (`engine/strength.rs`): para ELOs por debajo del suelo nativo, selección entre candidatos MultiPV reales mediante softmax sobre pérdida de Expected Points con tope de pérdida y PRNG con semilla (reproducible), colapsando mates a 1/0. **Probado**: 5 tests Rust (mate, posición igualada, presupuesto estricto fuerza la mejor jugada, presupuesto laxo desvía a veces, reproducibilidad por semilla).
- **Gestor de dos motores** (`engine/manager.rs`): procesos separados `play` y `analysis`. El motor de juego corre **mono-hilo a propósito** (lazy SMP no es reproducible; así `(secuencia de posiciones, semilla)` da las mismas jugadas); el de análisis usa el presupuesto de CPU/RAM. Modo nativo (`UCI_LimitStrength`+`UCI_Elo` acotado al rango anunciado) vs. controlador propio sub-nativo.
- **Comandos Tauri** (`commands/engine.rs`): `engine_init` (devuelve el `EngineInfo` con el rango de ELO real), `engine_play`, `engine_analyze` (emite `analysis://info` por línea), `engine_stop_play`, `engine_stop_analysis`. Descubrimiento perezoso del motor: la app arranca aunque Stockfish no esté presente (en navegador se usa el motor de reserva). Apagado limpio de los procesos hijos al cerrar.
- **Frontend**: `engineService` mapea a los comandos reales y transporta los parámetros del controlador; `gameStore` usa el rango de ELO **real anunciado por el motor** para decidir nativo vs. propio.
- **Probado (integración con Stockfish 16 real en `/usr/games/stockfish`)**: 5 tests Rust — handshake reporta identidad y rango `1320–3190`, SHA-256 de 64 hex; jugada con ELO nativo; jugada con controlador propio sub-nativo con líneas MultiPV; reproducibilidad por semilla con motor en frío; análisis que transmite `info` y devuelve líneas. Los tests se **saltan con aviso** si Stockfish no está instalado, para no bloquear CI.
- **Corte vertical verificado**: abrir app → tablero → mover → el motor responde → partida guardada (E2E 4/4 con el motor de reserva en navegador; la ruta de Stockfish real está cubierta por los tests de integración Rust).

## Hito 4 — ELO, estilos y calibración · Implementado y probado
- **Selector de ELO** (slider con marcas cada 50 + campo numérico exacto, cualquier entero 100–3200 sin redondeo) y **bandas de nivel** orientativas: implementados y probados desde el Hito 2.
- **Controlador de fuerza** nativo (`UCI_Elo` acotado al rango anunciado) vs. propio sub-nativo (softmax con semilla sobre pérdida de EP): implementado y probado en los Hitos 2–3 (TS y Rust).
- **Estilos de juego** ahora **afectan la jugada elegida**, no solo la etiqueta. La fuerza decide la jugada por defecto; un estilo no equilibrado **reordena entre los candidatos reales del motor** dentro de un presupuesto de pérdida de EP (`styleEpsilon`, 0.05), de modo que nunca hace al bot más fuerte ni jugar un disparate:
  - agresivo favorece capturas/jaques; defensivo favorece enroque y penaliza paseos del rey; posicional favorece centro y desarrollo.
  - La semántica de cada jugada (captura/jaque/centro/desarrollo/seguridad del rey) la aporta **chess.js** (única fuente de verdad); la selección vive en `domain/engine/styleSelect.ts` (puro y determinista por `(fen, líneas, estilo, semilla)`).
  - Cuando hay estilo activo, `resolveStrength` pide MultiPV ≥ 5 para tener candidatos reales entre los que elegir.
  - **Probado**: 11 tests Vitest (multiplicadores por estilo, cota de seguridad de EP nunca superada, agresivo captura más que equilibrado, determinismo por semilla, jugada ilegal no rompe, sin candidatos→null; + modelo EP cp→puntos).
- **Binario de calibración** (`cargo run --bin calibrate`): arnés real que juega partidas automáticas entre el controlador propio (objetivo) y anclas de `UCI_Elo` nativo, alternando color y con aperturas variadas, estima el ELO efectivo con un IC del 95% (aprox. logística) y **escribe en la tabla `elo_calibrations`**. Reglas y fin de partida mediante `shakmaty` (solo en este binario offline; la app sigue usando chess.js). **Probado**: compila y ejecutado de extremo a extremo (objetivo 900 vs ancla 1600, 2 partidas) escribiendo una fila con nota honesta de "muestra pequeña". Nota: una calibración con significancia estadística requiere cientos de partidas (ejecución larga, paso offline/CI); el arnés está completo, los números de muestra pequeña se etiquetan como orientativos.

## Hito 5 — Partidas / Biblioteca / PGN / FEN · Implementado y probado
- **Controles de tiempo**: presets Bullet/Blitz/Rapid/Classical + personalizado (minutos + incremento), con incremento Fischer; relojes y detección de bandera: implementados y probados desde el Hito 2.
- **Autoguardado** de la partida en SQLite al terminar: desde el Hito 2.
- **Biblioteca** (`LibraryPage`): lista de partidas guardadas con **búsqueda** (jugador/apertura), **filtros** (resultado, solo favoritas, solo analizadas), **favoritos** (estrella con alternar), **borrar** (con confirmación), **ver PGN** (modal con copiar al portapapeles) y **exportar PGN** (descarga de archivo). Estados vacíos distintos para "sin partidas" y "sin coincidencias".
- **PGN** (`domain/chess/pgn.ts`, puro): importación de **archivos con múltiples partidas**, con **comentarios** (`{}`/`;`), **NAGs** (`$n` y sufijos `!`/`?`/`!?`…) y **variantes recursivas** (RAV) en un árbol de jugadas; cada jugada se **valida con chess.js** (única fuente de verdad). Exportación con los Seven Tag Roster + movimientos, comentarios y variantes (round-trip). **Probado**: 8 tests (línea principal, multi-partida, comentarios+NAGs, variante en el nodo correcto, posición inicial `SetUp/FEN` con números de jugada correctos, jugada ilegal lanza `PgnError`, round-trip export→parse).
- **FEN** (`domain/chess/fen.ts`): validación (buena/mala/vacía), normalización de espacios, lado que mueve y número de jugada. **Probado**: 5 tests. Integrado en **"Empezar desde una posición (FEN)"** en la configuración de Juego (validación en vivo; el reloj arranca para el bando que mueve y, en modo bot, el motor mueve primero si le toca). "Copiar/pegar FEN": pegar+validar al iniciar; copiar PGN desde la Biblioteca.
- **Importación/exportación de archivos** portable (`lib/fileIo.ts`): descarga vía Blob y selección con `input[type=file]`, funciona en el navegador y dentro del webview de Tauri. (Diálogos nativos de guardar/abrir: refinamiento del Hito 9.)
- **Adaptadores** `GameRecord` ↔ PGN (`features/library/pgnAdapters.ts`): exportar un registro a PGN con cabeceras (fecha, ELO del bot, apertura/ECO, control de tiempo, terminación) e importar PGN a registros guardables.
- **Probado E2E (Playwright)**: Biblioteca muestra estado vacío; importar un PGN lo muestra en la lista y abre su PGN. 6/6 E2E en total (con las de Juego).
## Hito 6 — Game Review + Análisis · Implementado y probado
- **Modelo de Expected Points** (`domain/review/expectedPoints.ts`, puro): EP = P(victoria)+0.5·P(tablas), modelo logístico **propio** cp→probabilidad con pendiente dependiente del rating del jugador (`logisticScale(rating)`), uso de **WDL** del motor cuando está disponible y mates colapsados a 1/0, siempre desde la perspectiva del que mueve. Documentado como modelo propio, no una evaluación inventada del motor.
- **Clasificador** (`domain/review/classify.ts`, puro): umbrales públicos sobre pérdida de EP (Mejor ≤.02 / Buena ≤.05 / Imprecisión ≤.10 / Error ≤.20 / Error grave) con intervalos semiabiertos y tolerancia 1e-4, y prioridad Teoría > Brillante > Genial > Mejor > Oportunidad perdida > Excelente > Buena > Imprecisión > Error > Error grave.
- **Precisión** (`domain/review/accuracy.ts`, puro): por jugada `100·e^(−4.31·pérdidaEP)`, agregada como media de la media armónica y la media ponderada por volatilidad. Documentado (no es el CAPS de otra plataforma).
- **SEE / sacrificio** (`domain/review/see.ts`, puro): balance material de una jugada y verificación de sacrificio mediante capturas legales de **chess.js** (única fuente de verdad), insumo de la categoría Brillante.
- **Probado (dominio)**: 18 tests de EP+clasificación+precisión y 6 de SEE (24 en total).
- **Orquestador** (`features/game-review/reviewService.ts`): recorre cada jugada, evalúa la posición previa con MultiPV (mejor + 2ª línea para "única jugada buena"), reutiliza la evaluación cuando se jugó la mejor y, si no, evalúa la posición posterior (o estado terminal) con `flipEp`; compone EP, clasificación, precisión, libro de aperturas (ECO, solo ≤20 medias jugadas), sacrificio (SEE) y detección de error del rival. Reporta **progreso** por jugada y admite **cancelación** cooperativa. **Probado**: 2 tests sobre el motor de reserva (resumen coherente, cancelación devuelve parciales).
- **Página Game Review** (`features/game-review/GameReviewPage.tsx`): selector de partidas; ejecución con **barra de progreso y cancelar**; tablero en la media jugada vista con **flecha coloreada por la clasificación** de la jugada; **gráfica de evaluación Recharts clicable** (saltar a la jugada); **lista de movimientos coloreada** por clasificación con glifos; **detalle por jugada** (clasificación, precisión, pérdida de EP, mejor jugada, mejor línea en SAN); **resumen de precisión por bando**; **explorador de variantes** sobre el tablero que **no altera la partida original**; navegación con teclado (←/→). El resultado del análisis (precisión por bando + marca `reviewed`) se **persiste** en la partida.
- **Página de Análisis en vivo** (`features/analysis/AnalysisPage.tsx`): análisis con **MultiPV** transmitido por `engineService.analyze`, **iniciar/detener**, **barra de evaluación** (perspectiva de las blancas, cp→peones o mate), **líneas PV** con puntuación y SAN (clic en la jugada principal para reproducirla en el tablero), **cargar FEN** con validación y **posición inicial**; el tablero es interactivo (explorar jugadas re-dispara el análisis cuando está activo).
- **Honestidad del motor en navegador**: el Game Review y el Análisis usan el **motor de reserva** (negamax puro en JS) cuando no hay Stockfish; es más débil y se **limita la profundidad** (review ≤4, análisis ≤8) para mantener la UI responsiva. La aplicación de escritorio usa **Stockfish real** a la profundidad configurada en Ajustes. La UI avisa de ello explícitamente.
- **Probado E2E (Playwright)**: lista la partida sembrada y la analiza de extremo a extremo (resumen con precisión de ambos bandos y lista de jugadas); el análisis en vivo transmite líneas del motor para la posición inicial. 8/8 E2E en total.

## Hito 7 — Perfil y estadísticas · Implementado y probado
- **Rating Glicko-2 propio** (`domain/rating/glicko2.ts`, puro): implementación completa del sistema de Glickman (escala interna µ/φ, solucionador de volatilidad por el método de Illinois), documentado explícitamente como **rating interno de la app, no FIDE**. El RD crece en periodos sin partidas y se acota a un rango sano. **Probado**: 6 tests, incluido el **ejemplo canónico del paper** (1500/200 → 1464.06, RD 151.52, σ 0.05999) y propiedades (gana a más fuerte sube, pierde con más débil baja, tablas vs. igual apenas mueve, RD acotado).
- **Actualización de rating al terminar** una partida contra un bot (`gameStore`): se mapea el bot a un rival de su ELO (RD bajo), se calcula el nuevo Glicko-2 y se guarda el perfil + un punto en `rating_history`. Solo cuentan partidas decididas/tablas contra bot; el 2 jugadores local y las no terminadas se omiten. Mejor esfuerzo: nunca bloquea el guardado de la partida.
- **Persistencia de análisis** (tablas `analysis_runs` + `move_analyses`, ya en el esquema): nuevas funciones de repositorio `save_review`/`get_review`/`list_reviews` (Rust) y comandos Tauri; la **Game Review ahora guarda el análisis completo por jugada** (clasificación, EP antes/después, pérdida, precisión, mejor jugada, PV) y marca la partida con las precisiones. `get_review` **une con `game_moves`** para devolver color/SAN/FEN de cada jugada (insumo real para las estadísticas y para el entrenamiento del Hito 8). Equivalente en el mock del navegador. **Probado**: 1 test Rust de ida y vuelta (guardar → cargar, contexto unido, partida marcada, aparece en el listado global).
- **Agregador de estadísticas** (`domain/stats/aggregate.ts`, puro): desde las partidas y los análisis guardados calcula, **siempre desde la perspectiva del jugador humano**: totales y W/L/T con % de victorias, racha actual y mejor racha; desglose por color, por preset de tiempo y por **banda de ELO del rival**; actividad mensual; tendencia de precisión; **frecuencia de aperturas**; perfil de clasificación de jugadas; rendimiento por **fase** (apertura/medio juego/final) con tasa de error y precisión media; y **puntos débiles** con **umbral mínimo de muestra** (reglas que solo se activan con datos suficientes, para no inventar debilidades). **Probado**: 8 tests (totales/colores, rachas, buckets y aperturas, precisión solo del lado humano, clasificación/fases solo de jugadas humanas, y detección de debilidades con y sin muestra suficiente).
- **Panel de estadísticas** (`StatisticsPage`): cabecera con rating Glicko-2 (± RD) y ELO estimado; fila de récord; **evolución del rating** (Recharts), **actividad mensual** apilada, **tendencia de precisión**; tarjetas por color / tiempo / ELO del rival; aperturas más jugadas; **perfil de jugadas** coloreado por clasificación y **rendimiento por fase**; tarjetas de **puntos débiles** con severidad y tamaño de muestra. Estados honestos: aviso de "sin partidas" y de "analiza partidas para ver el perfil de jugadas" cuando no hay análisis.
- **Probado E2E (Playwright)**: el panel renderiza el récord agregado, el rating Glicko-2 y las aperturas a partir de partidas sembradas (no el estado vacío). 9/9 E2E en total.
- Nota de honestidad: las fases se delimitan por número de jugada (apertura ≤20 medias jugadas, medio juego ≤40, final después); es una heurística declarada, no una detección semántica de estructura. Los puntos débiles son reglas con umbral de muestra, no un modelo entrenado.
## Hito 8 — Entrenamiento · Pendiente
## Hito 9 — Productización · Pendiente
## Hito 10 — QA · Pendiente
## Hito 11 — GitHub y entrega · Parcial
- Repositorio privado `sagnelliluca-ux/chess.sagnelli.com`: ver sección de entrega.
- CI/CD e instalador de Windows: pendientes.

## Bloqueos conocidos
- **Instalador de Windows / prueba de instalación limpia**: este contenedor es Linux; el `.exe`/`.msi` se construye en CI (`windows-latest`). La verificación de instalación limpia en un Windows sin herramientas de desarrollo (§59, §75 pasos 1–2 y 26–30) debe realizarla el usuario siguiendo `docs/TESTING.md`. Hasta entonces el instalador se declara *implementado, no verificado en Windows real*.
- **Descarga directa de releases de GitHub** (binario oficial de Stockfish) está restringida por el proxy de red de este entorno; la obtención con verificación de hash se realiza en CI.
