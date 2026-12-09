# 0.21.13 (borrador, sin publicar): «un botón»

Petición del dueño (2026-11-03 16:47): arreglar lo posible con un botón hasta salud 100, el fallo al buscar
actualización, el «Seleccionar para lote» feo y la mejor configuración de Ajustes con un botón (barra solo con iconos).
Rama `un-boton-02112`. Solo lo verificado.

## Barra de tareas con nombres aunque «Solo iconos» estaba aplicado

- **Causa demostrada en el PC de desarrollo:** Vigia escribía `TaskbarGlomLevel`/`MMTaskbarGlomLevel` pero no avisaba a
  Explorer. Prueba roja/verde (2026-11-03 17:23, `tb-rojo.ps1`, solo HKCU y restaurado a 0):
  1. valor 2 en el registro, sin aviso → la barra no cambia;
  2. aviso `WM_SETTINGCHANGE` «TraySettings» → la barra pasa a nombres;
  3. vuelta a 0 + aviso → solo iconos.
- **Arreglo:** `Tweaks.ShellNotify` después de aplicar y de deshacer manda «TraySettings» si se tocó
  `Explorer\Advanced` o `Search` (`ShellAreas`). No reinicia el Explorador ni inyecta nada.
- Pruebas: selftest «barra de tareas: avisa a Explorer», `tools/ui-unboton-test.js` (falla si se quitan las llamadas;
  comprobado con mutación).

## Ajustes: «Aplicar la mejor configuración»

- El botón de arriba aplica lo seguro de siempre **más** cuatro de aspecto pedidos (`BestVisible`: `taskbar-icons`,
  `start-recs-off`, `file-extensions`, `search-icon`). Antes enseña la lista con «Lo que cambia» de cada uno y pide
  confirmar. Copia antes y Deshacer, como todo.
- Sigue fuera: reinicio, riesgo medio, experimental, retirados, Red/BIOS/Seguridad/Servicios/Actualizaciones,
  `print-off`, `boot-info`, `hags`, `hibernate-off`, `wer-off`, `update-control` y el contrario (`taskbar-nogroup`).
- `SafeForBatch` reescrita con paréntesis: lo común (no retirado, bajo, sin reinicio, estado recomendado/opcional)
  vale para los dos caminos.
- Pruebas: selftest (los cuatro existen y entran; aplicar con copia y Deshacer vuelve al valor exacto; el contrario no
  entra), `ui-pp-test` 96/0 (enseña la lista y no aplica nada hasta confirmar; incluye la barra).

## «Seleccionar para lote» → círculo ＋ / ✓

- Cada fila tiene un círculo pequeño (24 px, SVG) junto al estado; el texto queda en la etiqueta accesible y el globo
  («Elegir para aplicar con otros»). Vista en captura de `ui-pp-test`.

## Sugerencias: «Arreglar lo posible» y salud

- Botón que aplica de una vez lo que tiene arreglo con copia (`tweak:*`, `trim`, `sched`, `powermode`), tras enseñar la
  lista. Fuera: Hz (piden confirmar mirando la pantalla) y HPET (arranque y reinicio). C# filtra otra vez
  (`Suggestions.FixAllowed`); no instala drivers ni toca dispositivos.
- No restan salud los avisos que ellos mismos dicen que no son problema: `net-dns`, `startup-services`,
  `device-disabled`, `driver-standard` (y el CRC histórico, como antes). Un `device-error` real sigue restando.
- **Resource Hub proxy (ACPI\MSFT8000) con código 28/31:** su driver solo viene en Windows IoT/Enterprise
  (learn.microsoft.com/windows/apps/develop/devices-sensors/enable-usermode-access). Pasa a «Todo bien» como
  «Dispositivo sin driver a propósito». Otro dispositivo con 31 sigue siendo error (selftest + mutación).
- En el PC de desarrollo (`--suggest`, 17:2x): ya no sale «para arreglar»; quedan 3 avisos informativos que no restan.
  Lo que Sugerencias mide solo en la interfaz (red, CRC) no está en `--suggest`; la salud 100 en pantalla no está vista.

## Buscar actualizaciones

- No se encontró el error exacto de las 16:4x (ningún registro lo guardaba). Arreglos con prueba:
  - 403/429 de la API de GitHub (límite de 60 por hora) ya no se llama «sin conexión»; Vigia mira la página pública
    `releases/latest` (solo la redirección, sin seguirla) para saber la versión. Bajar e instalar sigue siendo Puente con
    firma.
  - El fallo queda anotado en `ui.log` («actualizaciones: no se pudo mirar …»).
  - El botón ya no se queda en «Buscando…»: a los 90 s vuelve y lo dice; el doble clic no lanza dos consultas.

## Verificado

- Compilación 0 errores; selftest 843 OK / 0 FAIL; `ui-pp-test` 96/0; `ui-sug-test` 58/0; `ui-news-test` 13/0;
  `ui-unboton-test` todo OK; `i18n-check` 0 errores (24 cadenas nuevas en en/pt/fr/de); resto de `ui-*-test` sin FAIL
  (apps/left no se pasaron: piden un escaneo de apps).

## Falta

- Ver la salud y los botones en la app instalada (requiere nueva build firmada y publicar con «publica 0.21.13»).
- `changelog.json` de 0.21.13.

## Pruebas con administrador y salud real (17:42–17:55)

- `tools/admin-pruebas.ps1` sobre `out/0.21.13` (un UAC, sin ventanas): acl-test todo bien (rc 0); puente-test 87 OK / 0 FAIL;
  signing-test 48 / 0; svc-api-test 11 / 0. Salida en `out/admin-0.21.13/`.
- `--suggest` con el código de `73b8755` en el PC de desarrollo + `chkScore` copiado de app.js: **salud 100**
  (info no puntuable: startup-services, device-disabled, driver-standard; 12 ok). Red y CRC se añaden en la
  interfaz; CRC y DNS no restan. Falta verlo en la pantalla de la app instalada.
- `--snap` con el ejecutable dev no sacó capturas: ya había una instancia VigiaDev abierta (mutex de instancia única).
