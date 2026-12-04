# RELEASE — Chess Desktop 1.0.0

## ⬇️ Descargar el instalador (ya construido y publicado)

El build de Windows se ejecutó con éxito en un runner `windows-latest` y el
propio runner publicó una **GitHub Release en borrador** con los instaladores:

1. Abre la pestaña **Releases**:
   **https://github.com/sagnelliluca-ux/chess.sagnelli.com/releases**
2. Entra en el borrador **"Chess Desktop v1.0.0"** y descarga
   **`ChessDesktop-Setup.exe`** (instalador NSIS, 106 MB). También están el
   `.msi`, `ChessDesktop.exe`, `SHA256SUMS.txt` y `BUILD-REPORT.md`.
3. Ejecuta `ChessDesktop-Setup.exe` en Windows 10/11 x64.
4. (Opcional) Pulsa **Publish release** para fijar el tag `v1.0.0` de forma
   permanente.

Verifica la descarga (PowerShell):
`Get-FileHash .\ChessDesktop-Setup.exe -Algorithm SHA256` debe dar
`9a53494c4f6ef0956d8634c197ebd735fe24eeef6fe39ae47db5c721dd569d96`
(todos los hashes en `SHA256SUMS.txt` de la release).

> La versión **portable** (ejecutable + `stockfish/` + README, sin instalador)
> va dentro del artefacto `ChessDesktop-Windows-x64` del run de Release
> (*Actions → Release → Artifacts*), ya que GitHub Releases no admite carpetas.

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
