# Vigia Dev: la de pruebas en el PC de desarrollo

Hasta 0.21.1 había dos sitios para probar: la VM (VigiaLab) y la versión publicada. La VM no tiene sensores reales
(temperatura de CPU, RAM y discos), así que algunos fallos solo salían cuando ya estaba publicada. Vigia Dev llena ese
hueco: la misma app, compilada como «dev», instalada **al lado** de la pública en el PC real, sin firma ni trámites.

## Uso

```bash
bash tools/dev.sh            # compila, selftest, instala (un «Sí» de UAC) → menú Inicio «Vigia Dev»
bash tools/dev.sh --rapido   # igual, sin selftest (para iterar en la interfaz)
bash tools/dev.sh --compilar # solo compila en out/dev/Vigia, sin instalar ni UAC
bash tools/dev.sh --quitar   # quita servicio, carpeta y acceso directo (los datos se quedan)
```

Cada instalación reemplaza la anterior. Para pasar a otra versión de Vigia Dev, se vuelve a ejecutar.
En la barra de la app sale la etiqueta **DEV** y el título de la ventana es «Vigia Dev».
`dev-commit.txt` (junto a `Vigia.exe`) dice de qué commit salió y si llevaba cambios sin commit.

## Qué la separa de la pública

| | Vigia (pública) | Vigia Dev |
|---|---|---|
| Programa | `%ProgramFiles%\Vigia\versiones\x.y.z` (Puente) | `%ProgramFiles%\VigiaDev\app` (`tools/dev-install.ps1`) |
| Datos, ajustes, copias de «Volver a como estaba» | `%LOCALAPPDATA%\Vigia` | `%LOCALAPPDATA%\VigiaDev` |
| Clave de las copias | `%PROGRAMDATA%\Vigia\claves` | `%PROGRAMDATA%\VigiaDev\claves` |
| Servicio de sensores | `VigiaSensores` / `Global\VigiaSensores` | `VigiaSensoresDev` / `Global\VigiaSensoresDev` |
| Inicio con Windows (`Run`) | valor `Vigia` | valor `VigiaDev` |
| Una sola ventana abierta | `Local\Vigia.SingleInstance` | `Local\VigiaDev.SingleInstance` |
| Actualizaciones | GitHub + Puente, firmadas | ninguna: se reemplaza con `tools/dev.sh` |
| Firma, notas, Puente | sí | no |

Las dos pueden estar abiertas a la vez y cada una lee su propio servicio de sensores.

## Lo que NO cambia (y por qué)

- **Va en Program Files y pide un «Sí» de UAC al instalar.** El servicio corre como SYSTEM y el ayudante de
  administrador de Vigia se niega a correr desde una carpeta que el usuario pueda modificar (`InstallTrust`). Si la
  carpeta fuera escribible, cualquier programa podría cambiar el `.exe` y Windows lo ejecutaría como SYSTEM. Esa
  protección no se quita para ir más rápido.
- **Con permisos de administrador no se ejecuta nada desde `out/dev`.** Revisión del instalador (2026-10-31):
  `dev-install.ps1` lanzaba `Vigia.exe --canal` desde `out/dev/Vigia` ya elevado, y esa carpeta la puede cambiar
  cualquier programa del usuario. Ahora copia primero a `%ProgramFiles%\VigiaDev\app.nuevo` (permisos de Program
  Files), comprueba el canal sobre esa copia y solo entonces cambia la versión. Lo único que pide UAC es el propio
  instalador (escribir en Program Files y registrar el servicio, que de verdad lo necesitan). El instalador público
  ya ejecutaba solo desde la carpeta protegida y verificada (`Setup.PrepareSensors` con `FilesProblem` e
  `InstallTrust`). Probado: el analizador de PowerShell no da errores y sin administrador sale con rc 3 sin tocar
  nada; la instalación elevada con el cambio queda pendiente del próximo `--instalar`.
- **Los ajustes que aplica son reales.** Vigia Dev cambia este PC igual que la pública. Lo que puede romper el
  sistema (Debloat, ajustes nuevos con riesgo, BIOS, apps de Windows) se prueba primero en VigiaLab. Vigia Dev sirve
  para la interfaz, los sensores y el hardware real.
- **Sus copias son suyas.** Lo que cambie Vigia Dev se deshace desde Vigia Dev. La pública no ve esas copias.
- **No hay sandbox.** El código de una compilación dev no está revisado y su servicio corre como SYSTEM. Solo se instala
  desde este repositorio, en este PC.

## Orden de prueba

1. `bash tools/dev.sh` mientras se trabaja: interfaz, sensores, hardware real.
2. VigiaLab para lo que toca el sistema a fondo o la instalación con Puente.
3. Candidato (`VIGIA_RELEASE_DRY=1 bash tools/release.sh`), firma y publicación, como siempre.
   `tools/release.sh` compila con `-p:Canal=publica` y se niega si `Vigia.exe --canal` no da 0, así que una
   compilación dev no puede acabar publicada.

## Verificado en el PC de desarrollo (2026-10-31, commit b6df913)

- `bash tools/dev.sh --compilar` y selftest de la compilación dev: 395 OK, 0 FAIL. La pública (`-p:Canal=publica`):
  395 OK, 0 FAIL; `--canal` da 0 en la pública y 10 en la dev. `release-test` 35/0, `i18n-check` 0 errores.
- `bash tools/dev.sh --instalar` con un «Sí» de UAC: `%ProgramFiles%\VigiaDev\app` (dueño Administradores; Usuarios
  solo leen y ejecutan), servicio `VigiaSensoresDev` en marcha (automático, LocalSystem), acceso directo en Inicio.
- `--probe` como usuario normal desde la carpeta instalada: `sensorService: true`, CPU 67,88 y 65,25 °C, cuatro
  discos con temperatura. La primera lectura tras instalar sale sin CPU: el servicio solo lee con Vigia Dev abierta y
  tarda unos segundos en despertar.
- La Vigia 0.21.0 instalada siguió abierta desde `%ProgramFiles%\Vigia\versiones\0.21.0` sin cambios; no existe
  servicio `VigiaSensores` en este PC.
- Primer intento: `sc.exe create` devolvió 1639 porque Windows PowerShell rompe las comillas de `binPath`. Se cambió a
  `New-Service`.

## Verificado en el PC real (2026-10-31 15:42, Vigia Dev 93cf09a+, sin administrador)

- Servicio «VigiaSensoresDev»: Running, LocalSystem. Bloque compartido: estado Ok.
- CPU: 74,75 °C leída por el servicio, Vigia sin elevar.
- RAM (SPD real, kit DDR5-6000 de 2 módulos): EXPO 1 / XMP 1 = 0,333 ns / 9,99 ns → 6000 MT/s CL30; EXPO 2 / XMP 2 = 0,357 / 14,28 → 5600 CL40; fábrica 0,416 / 16,64. Canales SMBIOS: «P0 CHANNEL A», «P0 CHANNEL B» → 2 canales. Temperatura de módulos 48,5–48,75 °C.
- Opciones de arranque (servicio): useplatformclock, useplatformtick, disabledynamictick y tscsyncpolicy = 0 → reloj por defecto de Windows.
- Salud de discos: C: 43 °C, vida 95 %, 5040 h, 1376 encendidos, 37,29 TB escritos; D: 38 °C, 10396 h, 2508 encendidos (HDD: vida no aplica); E: 45 °C, vida 100 %, 1090 h, 262 encendidos, 4,57 TB. Antes de 4c33e6d los NVMe salían «Vigilar» por leer campos NVMe como atributos ATA (5 y 10).
- No visto en pantalla: el aspecto de la ventana (solo verbos de consola).
