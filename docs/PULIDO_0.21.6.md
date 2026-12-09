# Pulido 0.21.6 (rama `pulido-0216`, sin publicar)

## Lo que más consume (`e55fb96`)
La tabla se quedaba en «Midiendo…»: el envío dependía de `ContainsFocus`, que con la interfaz web es falso. Ahora se envía
siempre que la tabla está activa; «juego delante» usa `GetForegroundWindow()`. Selftest y captura en el PC de desarrollo.
Falta probarlo en el PC del usuario.

## Apps de Windows: se podía hacer poco o nada
**Causa (escaneo real del PC de desarrollo):** la vista abría en modo «Seguro», donde solo se marcan apps opcionales de tu
usuario. En un Windows ya limpio hay 0: arriba salían 90 cosas protegidas en gris (62 apps del sistema y 28 runtimes,
drivers y antitrampas). Los 29 programas solo se podían marcar en «Avanzado», y casi todos (los que no son MSI) acababan
abriendo Configuración de Windows. Además, «Puente» salía como programa desinstalable.

**Cambio:**
- Fuera los tres modos, los nueve filtros y los seis contadores. Quedan dos pestañas: **Programas** y **Apps de Windows**,
  cada una con el número de cosas que se pueden quitar, más un buscador.
- Programas: cada fila tiene un botón **Desinstalar**. Pide confirmar y abre **el desinstalador del propio programa**
  (MSI: `msiexec /x {código}`; los demás: la orden de su entrada en «Desinstalar programas»). Vigia no añade parámetros
  silenciosos: confirmas tú en su ventana. Uno a la vez. Vigia espera a que el programa desaparezca de la lista
  (hasta 10 minutos) y lo dice; si lo cancelas, dice que sigue instalado.
- Se lanza desde el Vigia normal, con tus permisos, nunca desde el ayudante con permisos de administrador: la orden sale
  del registro, que en tu usuario puede escribir cualquier programa tuyo. Si el desinstalador pide administrador, lo pide
  Windows (UAC). Con Vigia abierta como administrador, la orden de un programa de tu usuario no se lanza: se abre
  Configuración.
- La orden se vuelve a leer del registro a partir de la clave del inventario (no se acepta texto de la interfaz). Solo se
  lanza un `.exe` que exista y tenga ruta completa; `msiexec` suelto, `rundll32`, `cmd`, PowerShell, `wscript`, `mshta`,
  `regsvr32`, rutas relativas o con `..` y `.bat` no se lanzan: en esos casos se abre Configuración.
- Lo protegido (partes de Windows, drivers, runtimes, antitrampas, Vigia y ahora **Puente**) queda oculto al final con
  «Mostrar»; sin casilla ni botón.
- Apps de Windows: se marcan una por una (también las útiles) y se revisa el plan como antes. El aprovisionamiento sigue
  con casilla aparte y segunda confirmación.
- La barra «0 seleccionadas» ya no se ve sin selección (el CSS le ganaba a `hidden`).

**Probado (PC de desarrollo, sin desinstalar nada):** compilación sin errores; selftest 542 OK / 7 FAIL, los 7 de
«juegos: Fortnite» porque Fortnite estaba abierto (el selftest se niega a tocar su configuración; sin cambios en ese
código); 5 pruebas nuevas OK (Puente protegido; análisis de la orden; casos peligrosos; lectura del registro).
Prueba de interfaz `tools/ui-apps-test.js` (Chrome sin ventana, WebView simulado): 55 OK / 0 FAIL, incluido confirmar,
mandar solo la clave, uno a la vez y mensajes. Captura `--snap`: Programas 28, Apps 6, botón Desinstalar en cada fila.
Traducciones en/pt/fr/de (`tools/i18n-add-apps-desinstalar.js`), `i18n-check` sin errores.

**Sin probar:** una desinstalación real (no se desinstaló nada sin orden). Falta probar en el PC del usuario.

## Equipo › Velocidad (rehecha)
- Dos cifras grandes: «Un hilo» y «Todo el procesador», en puntos (antes «M/s», que nadie entendía). Más es mejor.
- Si hay una medición anterior, al lado sale «N % más/menos que la vez anterior». Por debajo de un 5 % se muestra «Igual»: es un umbral elegido para no tomar el ruido normal como un cambio, no una cifra medida.
- Historial plegado («Mediciones anteriores»). Prueba de UI: `ui-simple-games-test.js` 73/0.

## Modo simple: inventario (verificado contra `Simple.cs` y `tweaks.json`)
- El catálogo tiene 50 ajustes: 41 activos y 9 retirados. Modo simple ya ofrece todos los activos que siguen pendientes: 23 marcados «Sí» y el resto como pregunta marcada «No» (experimentales: plan de energía, prioridad de juegos, GPU potente, USB y PCIe sin ahorro, ubicación…).
- Fuera del Modo simple, a propósito: cambiar el DNS, el reloj 0,5 ms, Liberar sola, los ajustes de cada juego, desinstalar apps o programas y lo de la BIOS. Son cosas que necesitan medir antes o que el usuario elija una por una.
- No se añadió nada.

## Sugerencias en esta PC (`--suggest`, solo lectura)
- Salió: «Conexión por cable estable» y «Sin input lag del sistema». Ningún aviso.

## Escudo de administrador en el .exe
- Decisión del usuario (2026-11-01): opción A, se deja como está. El manifiesto sigue en `asInvoker`; Vigia pide permiso solo en las acciones que lo necesitan. No se tocó nada.

## Sugerencias: tres mejoras (orden «procede», 2026-11-01)
1. **Re-Size BAR con cualquier gráfica (antes solo NVIDIA).** En vez de la BIOS, Vigia lee la ventana de memoria más grande que Windows le asignó a la tarjeta (cfgmgr32, recursos del dispositivo, solo lectura, sin admin). Apagado = 256 MB. Se ignora la gráfica integrada. AMD anterior a RX 6000 sale como «no lo admite». Si Windows arranca en Legacy/CSM, lo dice.
   - Verificado en este PC: RTX 4070 Ti SUPER → 16.384 MB por la vía nueva, igual que el BAR1 de nvidia-smi (16.384 MiB). La integrada AMD da 256 MB y se descarta. Con `VIGIA_REBAR_GENERIC=1` (`--rig`) sale «Activado.», igual que por nvidia-smi.
   - No probado con una AMD o Intel Arc real (no hay en esta PC).
   - Por qué no un lector de la BIOS: los offsets de la variable `Setup` son de una placa y una versión de BIOS concretas (MSI MS-7D75 1.R3). Leer lo que Windows ve sirve en cualquier placa y no toca el firmware.
2. **DNS medido → Sugerencias.** Red guarda la última medición (`red-dns-ultima.json` en la carpeta de datos: navegar o un juego). Sugerencias la usa si tiene menos de 30 días; no mide nada por su cuenta. Si otro DNS va mejor: aviso «info» con enlace a Red (cambiar sigue siendo con botón y copia). Si no: «Tu DNS va bien». En este PC: «Tu DNS va bien para Valorant · OpenDNS 78 ms en encontrar y conectar · Medido hoy».
3. **Velocidad antes/después del Modo simple.** Al terminar el Modo simple con cambios se guarda la fecha (`simple-ultima.json`) y sale el botón «Comparar la velocidad» (abre Equipo › Velocidad). Velocidad compara con la última medición de antes del Modo simple y dice que esta prueba mide el procesador: casi ningún ajuste la cambia; sirve para ver que nada empeoró. Sin medición de antes, lo dice; no se inventa comparación.
   - Comparación real en tu PC: pendiente (necesita medir, aplicar y volver a medir).

Pruebas: selftest 575 OK / 0 FAIL (+7 rebar, +4 DNS). UI: simple-games 80/0, Red 70/0, bench 24/0, monitor 91/0. i18n en/pt/fr/de: 0 errores, 0 sin traducir.

## Cierre de pendientes (orden «termina esto», 2026-11-01)
- **Captura de Memoria (`--snap mem@es`)**: ya sale en 14 s, sin colgarse (antes rc=124). Revisada a ojo: bien.
- **«Lo que más consume»** en esta PC (captura real del Monitor): enseña procesos reales; ya no se queda en «Midiendo».
- **Apps de Windows** con la lista real de esta PC (`--apps-scan`: 28 programas, 6 apps marcables): prueba de UI 55/0; marcar no ejecuta nada. No se desinstaló nada.
- **Velocidad antes/después del Modo simple, con mediciones reales**: 3 mediciones seguidas sin juego abierto: un hilo 868–885 puntos (≤2 %), todo el procesador 19.112–19.281 (<1 %). Ahora el 5 % de «igual» se apoya en un dato medido y no en una suposición. Se marcó el Modo simple **solo en los datos de prueba** (no se aplicó ningún ajuste a Windows), se midió otra vez (877 / 19.009) y Velocidad dijo «Igual que antes del Modo simple». La comparación con ajustes de verdad aplicados queda para tu PC, con tu botón.
- **Arreglo: números en español** — `num()` se creaba una vez al cargar, con el idioma de ese momento; si el idioma cambiaba, quedaba «19,112 puntos» (en español eso es 19 coma 1). Ahora se elige el formato en cada llamada: es «19.009», en «19,009», fr «19 009». «puntos» ya se traduce (points/pontos/Punkte).
- **Arreglo menor**: el párrafo de la comparación ya no ocupa todo el ancho (60ch, igual que los otros).
- **Capturas**: nueva vista `hw-bench` (`--snap … hw-bench@es`) para Equipo › Velocidad.
- **Liberar sola**: activa en la Vigia instalada (60 %, cada 5 min). Esta PC tiene un 31 % de uso y 31 GB, así que no actuó nunca y no hay `memoria.log`. Es lo esperado: además del 60 %, hace falta tener menos de 2 GB libres (la pantalla ya lo dice). No se forzó llenando la RAM porque congela el equipo. La regla se separó en `Memory.AutoWhen` (función pura) con 4 casos nuevos en el selftest.
- **og.png**: ninguna página lo usaba (las etiquetas apuntan a `og-en.png`, que está al día: sin versión, sin «MIT», «Vigia» sin tilde) y ya estaba excluido del despliegue. Quitado del repo y de `.vercelignore`. Web no desplegada (no hace falta: no cambia nada servido).
- **Ratón**: no se puede probar sin mover un ratón físico; queda para tu PC.

Pruebas: selftest 579 OK / 0 FAIL. UI: simple-games 80/0, Red 70/0, bench 24/0, monitor 91/0, Apps 55/0. i18n 0 errores, 0 sin traducir.
