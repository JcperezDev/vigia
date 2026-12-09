# Permisos de Vigia

Desde esta candidata 0.21.12, por autorización explícita del dueño, la versión pública se abre **completa como administrador** (`requireAdministrator`). El escudo/UAC es esperado. La GUI ya elevada ejecuta las operaciones sin un segundo broker/UAC. El inicio con Windows usa una tarea interactiva protegida y arranca solo en bandeja; apagarla se respeta. No se cambian las políticas UAC.

Diseño, consecuencias, traducciones y pruebas pendientes: [ADMIN_STARTUP_0.21.12.md](ADMIN_STARTUP_0.21.12.md). La validación VM histórica de `asInvoker` no certifica este diseño. El canal dev conserva `asInvoker` y nunca registra autostart. Las secciones de ayudante siguientes describen el camino conservado para procesos sin elevar, no el token de la GUI pública.

Código: `app/Vigia/Elevation.cs` (ayudante y canal), `app/Vigia/AdminOps.cs` (lista cerrada y validación).

## Por qué un ayudante y no un servicio

El broker conservado es bajo demanda y valida a su cliente. No es el mecanismo del inicio elevado nuevo. El servicio SYSTEM de sensores sigue siendo exclusivamente lector, sin aceptar órdenes; no se usa como lanzador de la interfaz.

## Garantías del canal

- Tubería con nombre aleatorio creada por la ventana **antes** de abrir el ayudante (`FirstPipeInstance`): nadie puede
  haberla creado antes.
- ACL de la tubería: solo tu usuario (lectura y escritura) y SYSTEM; acceso por red **denegado**.
- Cada lado comprueba al otro: la ventana, que el cliente es el PID que ella abrió y el mismo `Vigia.exe`; el ayudante,
  que el dueño de la tubería es el PID recibido, el mismo `Vigia.exe` y la misma cuenta. Si en UAC se elige otra cuenta
  de administrador, el ayudante no arranca.
- El ayudante **no arranca** si su carpeta no está protegida (`InstallTrust`: dueño Administradores/SYSTEM, sin permisos de
  escritura para Users, Authenticated Users, Everyone, INTERACTIVE ni paquetes de apps, y sin enlaces). Desde
  `%LOCALAPPDATA%\Programs` no funciona: primero hay que migrar con Puente.
- Mensajes: solo nombres de `AdminOps.Names`. Cada parámetro se valida **otra vez dentro del ayudante**: ids con forma fija
  (`IdRx`, `CleanRx`), letras de unidad, rutas `.iso` locales fuera de carpetas del sistema (`PathGuard`), números en rango.
  Ningún mensaje lleva rutas de programas, claves de registro, texto de PowerShell, CMD ni líneas de órdenes.
- `VIGIA_DATA` y `VIGIA_FORTNITE_INI` se ignoran dentro del ayudante. No hay variable ni opción que abra el ayudante desde una carpeta sin proteger (selftest: «VIGIA_DEV=1 no abre el ayudante…»).

## Cuánto vive el ayudante (comportamiento previsto)

- Se abre solo cuando pides algo que necesita administrador (aviso UAC). Abrir Vigia o mirar el Monitor no lo abre.
- **Se cierra solo a los 10 minutos sin operaciones privilegiadas pedidas por ti** (`Elevation.IdleLimit`). El plazo
  cuenta desde que **termina** tu último pedido; mientras uno está en marcha (una ISO a USB, un análisis largo) no corre,
  así que el cierre nunca corta una tarea.
- Las lecturas automáticas (`Elevation.Background`: `telemetry`, `memAuto`, `undoRetired`, `ping`) se atienden si el
  ayudante ya está abierto, pero **no renuevan el plazo**, y si está cerrado **no lo vuelven a abrir** ni piden UAC: el
  Monitor sigue funcionando sin permisos y la temperatura del procesador dice «Temperatura de CPU no disponible».
- Al cerrarse, el siguiente pedido tuyo vuelve a mostrar el aviso UAC y abre otro ayudante; nada queda a medias.
- Pruebas: selftest (plazo, tarea larga, lecturas de fondo, pedido partido en dos al vencer el plazo) y VigiaLab
  (cierre a los 10 min con el Monitor abierto y nueva solicitud con UAC; `informes/VM_VALIDATION_REPORT.md`, filas 26 y 29).

## Clasificación de operaciones

### Con administrador (pasan por el ayudante) — 42

| Área | Operaciones | Por qué necesita administrador |
|---|---|---|
| Ajustes | `tweaksApply`, `tweaksRevert`, `undoRetired`, `sugFix` | Registro de la máquina (HKLM), `powercfg`, `bcdedit`, servicios |
| Servicios / inicio | `startupSet`, `startupRemove`, `startupOffAll`, `autoStartRepair` | Entradas de HKLM, servicios, tarea vieja elevada |
| Apps (Debloat) | `appsScan`, `appsPreview`, `appsRun`, `appsCancel`, `appsRestore`, `bloatRemove`, `simpleRun` | Inventario de todos los usuarios y aprovisionadas; quitar aprovisionamiento |
| Seguridad | `secEnable`, `secScan`, `secGet` | Defender, SmartScreen y TPM solo se leen/cambian con administrador |
| Discos | `optRun`, `optAnalyze`, `optCancel` | `defrag` / TRIM |
| Limpieza | `cleanRun`, `cleanScan` | Carpetas del sistema (caché de Windows Update, temporales de Windows): tu usuario no puede ni listarlas |
| Memoria | `memFree`, `memAuto` | Vaciar la lista de espera (`SeProfileSingleProcessPrivilege`) |
| Procesos | `procClose` | Cerrar procesos de otros usuarios o elevados (solo los de la última lista mostrada) |
| Copias | `backupRestore`, `restorePoint` | Restaurar HKLM/servicios; punto de restauración del sistema |
| Diagnóstico | `healthScan`, `diagRun` | Opciones de arranque (`bcdedit`) y SMART de discos |
| ISO / USB | `isoInspect`, `isoBuild`, `isoCancel`, `usbList`, `usbWrite` | Montar la ISO (virtdisk, sin letra), DISM, borrar y formatear una memoria USB extraíble (proveedor de almacenamiento de Windows por WMI; sin PowerShell) |
| Monitor | `telemetry` | Sensores de la placa. La captura de FPS (ETW) ya no pasa por el ayudante: no tiene botón desde 0.20.11 y solo existe como prueba de consola (`--fps-probe`) |
| Juegos | `gamePrio` | Prioridad alta de un juego de «Tus juegos» (`Image File Execution Options\<juego>.exe\PerfOptions`, `CpuPriorityClass`), por id de la lista; nunca una ruta |
| BIOS | `biosGet`, `biosApply`, `biosUndo`, `biosReboot` | Leer Setup requiere SeSystemEnvironmentPrivilege. Solo escribe con catálogo exacto, copia, revisión de cambios y aceptación de riesgos; verifica la relectura. Deshacer protege cambios ajenos. Reiniciar sigue siendo un botón aparte. |
| Driver | `pawnInstall` | Instalar PawnIO (solo si respondes «Sí» en el aviso del Monitor) |
| Drivers | `drvRestorePoint` | Punto de restauración del sistema justo antes de abrir el instalador de un driver; solo ids conocidos (`nvidia-gpu`, `amd-gpu`, `amd-chipset`) |
| Control | `ping` | Comprobar que el ayudante responde |

Las «suaves» (`appsScan`, `appsPreview`, `telemetry`, `memAuto`, `undoRetired`, `healthScan`, `diagRun`, `secGet`, `cleanScan` y los
`*Cancel`) no abren el aviso de UAC por su cuenta: si el ayudante no está abierto, se hace la versión sin permisos
o se espera a que lo abra una acción tuya.

Sin permisos, las lecturas no inventan resultados: «Reloj del sistema» y «TPM» dicen *«Solo se puede leer con permisos
de administrador; esta vez no se pudo revisar»* en lugar de «todo por defecto» o «no hay TPM». En Limpieza, una carpeta
que tu cuenta no puede listar sale como *«Sin permisos para mirar»* (se puede elegir igual; limpiar la hace el ayudante), no
como «0 bytes».

### Operaciones de usuario (también heredan el token elevado de la GUI pública)

| Área | Operaciones |
|---|---|
| Ajustes de Vigia | `settingsGet`, `settingsSet`, `version`, `supportGet`, `openSource`, `openUrl` (solo HTTPS a la lista de sitios; en GitHub solo `github.com/JcperezDev/…`) |
| Lecturas | `suggest`, `tweaksList`, `bloatList`, `startupList`, `simplePlan`, `backupsList`, `optStatus`, `rates`, `drift`, `gamesGet`, `biosGet`, `biosSupport`, `displayStatus`, `toolsList`, `procWatch` |
| Tu usuario | `autoStartSet` (tarea elevada protegida; exige la misma cuenta/sesión), `wallGet`, `wallSet`, `displayStretch`, `displayKeep`, `displayRestore` (pantalla con `CDS_UPDATEREGISTRY`, sin `CDS_GLOBAL`), `fortniteApply` (.ini en tu perfil), `rigKeep`, `fpsDelete`, `appsExport`, `appsSettings`, `appsUninstall` (abre el desinstalador del programa con tus permisos; si necesita administrador lo pide Windows, nunca el ayudante) |
| Diálogos | `isoPick`, `isoSaveAs`, `usbPickIso`, `isoShow`, `procReveal`, `secOpen`, `toolOpen` |
| Descargas | `isoGetWindows`, `isoDlCancel` (ISO oficial de Microsoft a tu carpeta), `usbCancel` |
| Drivers | `drvList` (sin red), `drvCheck` (pregunta la versión a NVIDIA/AMD), `drvGet`, `drvCancel` (descarga el instalador oficial a `%LOCALAPPDATA%\Vigia\drivers`; la interfaz manda solo el id, la URL la pone Vigia y solo de los hosts de la marca; firma Authenticode válida y firmante exacto, si no se borra), `drvLaunch` (abre ese instalador con `runas`: el UAC lo pide Windows; solo si se descargó y verificó en esta sesión y hay punto de restauración de los últimos 30 min para ese driver) |
| Herramientas | `toolInstall` (WinGet con el paquete verificado; WinGet pide UAC él mismo si el instalador lo necesita) |
| Actualizar | `updateCheck`, `updateRun` (abre Puente, que pide UAC para instalar) |
| Reinicio | `rebootNow`, `rebootCancel` (`shutdown /r`, permitido a la sesión interactiva) |
| PawnIO | `pawnAnswer` (solo guarda tu respuesta; la instalación es `pawnInstall`) |

`autoStartSet` y `displayStretch` salieron de la lista del ayudante a propósito: escriben en tu usuario (HKCU / tu pantalla),
y hacerlo desde el ayudante las mandaría a la cuenta equivocada si UAC se aprueba con otra cuenta.

## Pruebas

`Vigia.exe --selftest` (secciones «permisos (carpeta protegida)» y «permisos (operaciones de administración)») comprueba:
comando fuera de la lista rechazado, parámetros con rutas/`..`/caracteres de control rechazados, ISO solo local y `.iso`,
cada fallo devuelve a la pantalla su «terminado», y el inicio con Windows nunca abre el ayudante.

**Pendiente de validar en VM con UAC activado** (en el PC de desarrollo UAC está desactivado, así que el aviso no aparece):
que cada operación de la tabla de administrador muestre UAC una sola vez por sesión y funcione, y que las de la tabla sin
administrador funcionen con una cuenta estándar.
