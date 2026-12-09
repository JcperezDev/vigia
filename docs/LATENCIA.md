# Antes y después: FPS y latencia de drivers

> **Quitado de la interfaz (noviembre 2026).** El panel «Antes y después» (FPS / Latencia) ya no sale en la
> vista Juegos. El motor (`Latency.cs`, `latencyRun`/`latencyCancel`) sigue en su sitio: esto describe cómo
> funciona por dentro, no lo que ve hoy el usuario.

Juegos › **Antes y después** compara mediciones hechas en el propio PC. No trae números de ejemplo: si no hay mediciones, lo dice.
La web (`landing/`, sección «Medido, no prometido») usa el mismo formato y solo publica mediciones reales hechas con Vigia.

## FPS (medios, 1 % bajos, 0,1 % bajos)

Salen del detector de tirones (`Fps.cs`, ver `docs/TIRONES.md`): tiempos entre fotogramas de la cadena de presentación
(ETW de DXGI/D3D/DxgKrnl). Los juegos de Riot se rechazan antes de abrir la traza.

- **FPS medios**: fotogramas / tiempo de la partida medida.
- **1 % bajos / 0,1 % bajos**: media del 1 % (0,1 %) de intervalos entre fotogramas más lentos, pasada a FPS. El 0,1 % necesita
  al menos 1000 intervalos; con menos, la interfaz dice «sin muestras» en vez de inventarlo.
- La referencia es la partida marcada como referencia en el detector (o la primera de ese juego). Las demás muestran el
  porcentaje frente a ella. Para que la comparación valga: mismo juego, mismo modo, misma duración.

## Latencia de drivers (µs)

`Latency.cs`. Sesión ETW del núcleo con `DeferedProcedureCalls | Interrupt | ImageLoad`: cada evento DPC/ISR trae la duración
de esa ejecución (la misma fuente que usan xperf y Windows Performance Recorder). No mira procesos ni juegos, no inyecta nada.

- **Media total**: duración media de una ejecución DPC o ISR, en microsegundos.
- **Máximo total**: la ejecución más larga de la ventana.
- También se guardan p99, DPC e ISR por separado, cuántas pasaron de 500 µs y de 1 ms, y los 8 drivers con el máximo más alto
  (dirección de la rutina → módulo del núcleo cargado; si no cae en ninguno, «?», que la interfaz no muestra).
- Drivers conocidos llevan una explicación y qué hacer (`Latency.Explain`). Lo desconocido no se adivina.
- Necesita administrador: la app lo pide con UAC (`AdminOps`, `latencyRun` / `latencyCancel`). Solo corre cuando la persona pulsa
  «Medir latencia»; 30 s, 1 min o 2 min.
- Historial: `latency.json` en la carpeta de datos de Vigia (`Settings.Dir`); cada medición se borra desde la interfaz.

Línea de órdenes (con permisos):

```
Vigia.exe --latency-probe <30|60|120> <salida.json> [--guardar]
```

Sin `--guardar` solo escribe el JSON; con `--guardar` también lo añade al historial. Sale con 0 si midió y 1 si no
(el JSON trae `error`).

### Límites (dichos tal cual)

- Ruido medido en este PC (Ryzen 9 9900X, RTX 4070 Ti SUPER, 2026-10-31, 0.21.2 Dev): dos mediciones seguidas de 60 s, sin
  cambiar nada, dieron media 9,699 y 9,472 µs y máximo 170,5 y 140,7 µs. El máximo se movió un 17 % sin tocar nada: una
  diferencia de ese tamaño no es una mejora. Medir varias veces y comparar medias.

- Mide todo el PC. Cambia según lo que esté abierto: comparar solo mediciones hechas en la misma situación y con la misma duración.
- La traza tiene un costo pequeño mientras dura; no se deja encendida.
- No es la misma cifra que muestran otras herramientas con nombres parecidos: es exactamente lo de arriba.

## Publicar en la web

`landing/bench.json`. Solo mediciones reales hechas con Vigia, cada una con `version`, `at` (fecha ISO), `pc` y `seconds`;
la referencia lleva `"ref": true`. Una entrada sin `version` o sin `at` no se dibuja.

```json
{
  "fps":     [{ "at": "…", "version": "0.21.2", "pc": "…", "seconds": 300, "game": "…", "label": "antes", "avg": 0, "low1": 0, "low01": 0, "ref": true }],
  "latency": [{ "at": "…", "version": "0.21.2", "pc": "…", "seconds": 60, "label": "reposo", "avgUs": 0, "maxUs": 0, "ref": true }]
}
```

Pruebas: `tools/ui-bench-test.js` (panel de la app) y `tools/landing-bench-test.js` (web, 5 idiomas, sin publicar datos de prueba).
