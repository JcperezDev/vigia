# Detector de tirones

> **Quitado de la interfaz (noviembre 2026).** El panel «Detector de tirones» ya no sale en la vista Juegos
> porque cargaba de forma rara. El motor (`Fps.cs`, `stutterRun`/`stutterCancel`) sigue en su sitio: esto
> describe cómo funciona por dentro, no lo que ve hoy el usuario.

En **Juegos → Detector de tirones**. La persona pulsa «Vigilar mi próxima partida», acepta UAC una vez y juega.

## Qué mide y de dónde sale

- Lo mismo que la captura de FPS que ya existía (`Fps.Measure`): los eventos `Present` de DXGI (y D3D9 como reserva) que Windows publica por ETW. Vigia **no inyecta nada, no se mete en el juego ni lee su memoria**.
- Solo mide el proceso que está **delante** (ventana en primer plano) y solo mientras está delante; si la persona sale del juego, se pausa.
- **Tirón** = un intervalo entre fotogramas de al menos el doble de la mediana y 4 ms más (`Fps.Stats`, sin cambios).
- Se guarda por partida: número de tirones, tiempo perdido en ellos, **peor intervalo** (`WorstMs`, nuevo), media y P99 en ms, y el **pico de RAM en uso** (`RamMaxPct`, nuevo; `GlobalMemoryStatusEx`, el mismo dato que el Administrador de tareas), muestreado una vez por segundo mientras el juego está delante.
- Veredicto en la interfaz, solo con lo medido: 0 tirones → «Sin tirones»; < 1/min → «Algún tirón suelto»; < 5/min → «Tirones de vez en cuando»; resto → «Muchos tirones». Si la RAM llegó al 90 % o más, se dice; si no, no se inventa causa.
- La tarjeta no muestra FPS: solo tirones, ms entre fotogramas y RAM.

## Juegos de Riot

Nunca se miden: `Fps.Riot` (Valorant, League of Legends y su cliente). Con uno delante, el estado es «riot» y se sigue esperando otro juego; `Fps.Measure` además lo rechaza antes de abrir la sesión ETW (doble cierre, probado en el selftest).

## Permisos

Una sesión ETW de `Present` solo se abre con permisos de administrador. Sin elevar Vigia:

- `stutterRun` está en la lista cerrada del ayudante (`AdminOps.Names`): pide UAC al pulsar el botón, nunca solo.
- El pedido dura la partida (`Fps.RunAsync` espera el juego como mucho 15 min y luego mide 3, 5 o 10 min); el ayudante no se cierra por inactividad mientras trabaja.
- `stutterCancel` es suave (`AdminOps.Soft`): no pide UAC.

## Verificado (2026-10-31)

- `dotnet build` y `tools/dev.sh --compilar`: sin errores.
- Selftest de Vigia Dev: **428 OK / 0 FAIL**, con las pruebas nuevas: peor intervalo (20 ms con tirones, 4 ms sin ellos, sobre serie sintética), Riot fuera del detector, `Measure` con Valorant rechazado antes de ETW, RAM en uso leída (47 % en ese momento), `stutterRun` pide el ayudante y `stutterCancel` no, duración fuera de rango rechazada.
- `tools/ui-simple-games-test.js` (Chrome sin ventana, backend simulado): **39 OK / 0 FAIL**, con 13 pruebas del detector (botón, duración, Riot, cancelar, progreso, veredictos, sin FPS, borrar).
- `tools/i18n-check.js`: 0 errores en en/pt/fr/de (textos en `tools/i18n-add-tirones.js`).

## Sin probar

- **Una partida real.** Necesita UAC y un juego (no de Riot) delante; no se hizo desde la consola del asistente. Paso exacto: abrir Vigia Dev → Juegos → Detector de tirones → «Vigilar mi próxima partida» → «Sí» en UAC → abrir Fortnite u otro juego y jugar 5 min. El resultado aparece en la misma tarjeta.
