# RELEASE — Chess Desktop 1.0.0

## ⬇️ Descargar el instalador (ya construido en Windows real)

El build de Windows **ya se ejecutó con éxito** en un runner `windows-latest`.
Descarga el instalador desde tu repositorio privado:

1. Abre: **https://github.com/sagnelliluca-ux/chess.sagnelli.com/actions/runs/47272585676**
2. Baja hasta **Artifacts** y descarga **`ChessDesktop-Windows-x64`** (un `.zip`).
3. Descomprime. Dentro está `ChessDesktop-Setup.exe` (instalador NSIS, 106 MB),
   `ChessDesktop.exe`, el `.msi`, la carpeta `portable/`, `licenses/`,
   `SHA256SUMS.txt` y `BUILD-REPORT.md`.
4. Ejecuta `ChessDesktop-Setup.exe` en Windows 10/11 x64.

Verifica la descarga (PowerShell): el SHA-256 de `ChessDesktop-Setup.exe` debe ser
`c8765774ca5f6783b872dfa2ce930e9d42250b3bf71e82e7b9c3526b503f3efe`
(todos los hashes en `BUILD-REPORT.md`).

> Para una **release en borrador permanente** con los instaladores adjuntos (en
> vez de un artefacto que caduca a los 30 días), hay que publicar el tag `v1.0.0`.
> El entorno de desarrollo de Claude no puede crear tags (el proxy bloquea esa
> operación); créalo tú desde tu clon: `git tag v1.0.0 && git push origin v1.0.0`,
> o lánzalo en *Actions → Release → Run workflow*. Eso dispara el mismo build y
> adjunta los `.exe`/`.msi` a la GitHub Release en borrador.

---

Esta carpeta describe los entregables de distribución y **cómo obtener los
binarios reales de Windows**. Los ejecutables de Windows (`.exe`/`.msi`) **no se
versionan en git**: se construyen en un Windows real (runner `windows-latest` de
GitHub Actions, workflow `release.yml`) y se publican como:

1. **Artefacto del workflow** `ChessDesktop-Windows-x64` (pestaña *Actions* → la
   ejecución de *Release*). Contiene la carpeta `RELEASE/` completa:

   ```
   RELEASE/
   ├── ChessDesktop-Setup.exe        ← instalador NSIS (entregable prioritario)
   ├── ChessDesktop.exe              ← ejecutable de la aplicación
   ├── ChessDesktop-1.0.0-x64.msi    ← instalador MSI (best effort)
   ├── portable/
   │   ├── ChessDesktop.exe
   │   ├── stockfish/                ← motor oficial junto al ejecutable
   │   └── README.txt
   ├── licenses/
   │   ├── STOCKFISH-GPL-3.0.txt
   │   └── THIRD-PARTY-LICENSES.txt
   ├── SHA256SUMS.txt
   └── BUILD-REPORT.md               ← tamaños, SHA-256 y versiones reales
   ```

2. **Release en borrador** (solo cuando se publica un tag `v*`): los mismos
   archivos adjuntos a una GitHub Release privada en borrador.

## Por qué no están aquí los `.exe`

El `.exe`/`.msi` nativo de Windows se compila con el toolchain MSVC + WebView2,
que **solo existe en Windows**. El entorno de desarrollo de este repositorio es
Linux; por eso el build de Windows se realiza en CI sobre Windows real, con el
Stockfish oficial 16.1 descargado y verificado por SHA-256. Commitear un `.exe`
generado en otra plataforma, o uno antiguo renombrado, sería deshonesto y queda
excluido por diseño.

## Verificación de la instalación limpia en Windows

Última comprobación del producto, a cargo de una persona en Windows 10/11 x64
sin herramientas de desarrollo: seguir `docs/TESTING.md`. Mientras no se ejecute,
el instalador se declara *generado y construido en Windows real por CI, pero no
verificado en una instalación limpia*.
