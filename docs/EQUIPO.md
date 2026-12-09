# Panel «Equipo»

En **Revisar → Equipo**. Seis pestañas: Procesador, Placa, Memoria, SPD, Gráfica y Velocidad. Código propio (`app/Vigia/HwPanel.cs`), sin programas ni librerías nuevas.

## De dónde sale cada dato

| Pestaña | Fuente | Sin dato |
|---|---|---|
| Procesador | `Win32_Processor` (nombre, zócalo, núcleos, hilos, velocidad base, familia/modelo/revisión), `GetLogicalProcessorInformationEx` (cachés), lo que .NET detecta del propio procesador (instrucciones) | N/D |
| Placa | `Win32_BaseBoard`, `Win32_BIOS`, `Win32_ComputerSystem`. Rellenos de fábrica («To Be Filled By O.E.M.», «Default string»…) cuentan como no dichos | N/D |
| Memoria | `Win32_PhysicalMemory` (ranura, canal según la SMBIOS, modelo, tamaño, velocidad actual). Timings: los del perfil EXPO/XMP cuya velocidad coincide con la de ahora (±150 MT/s); si dos perfiles a esa velocidad discrepan, ninguno | N/D con motivo |
| SPD | Perfiles EXPO/XMP y parte de fábrica leídos de la propia RAM por **Sensores de Vigia** (servicio SYSTEM, solo lectura). CL-tRCD-tRP-tRAS en ciclos a la velocidad nominal del perfil | «?» por dato; motivo si no hay SPD |
| Gráfica | `Win32_VideoController` (driver, fecha, resolución y Hz de esa salida); memoria de vídeo del registro del driver (`HardwareInformation.qwMemorySize`; WMI la corta en 4 GB). Adaptadores virtuales fuera | N/D |
| Velocidad | Prueba propia: un bucle fijo de enteros y coma flotante, 3 s en un hilo y 3 s en todos. Resultado en millones de vueltas por segundo. Solo al pulsar «Medir ahora»; con un juego conocido abierto se niega. Historial (20) en `bench.json` | «Todavía no has medido» |

Límites dichos en la interfaz: los timings son los **del perfil guardado en la RAM**; si se cambiaron a mano en la BIOS, Windows no deja leer los que usa el controlador. La prueba de velocidad sirve para comparar el PC consigo mismo, no con otros programas.

SPD: tRCD, tRP y tRAS van detrás de tAA en los dos formatos (EXPO: +8, +10, +12 del perfil; XMP 3.0: +15, +17, +19). Valores fuera de rango (tRCD/tRP 8–25 ns, tRAS 20–60 ns) se descartan y salen «?».

## Verificado (2026-10-31)

- Selftest de Vigia Dev: **438 OK / 0 FAIL** (10 pruebas nuevas: familia/modelo, cachés, rellenos SMBIOS, tipo de RAM, SPD sintético EXPO+XMP → 6000 30-36-36-76, fábrica 4800 CL40, tRCD ilegible → «?», sin SPD → motivo, bucle de velocidad, instrucciones).
- `--hw-dump` en este PC, sin permisos: Ryzen 9 9900X, AM5, 12 núcleos/24 hilos, 4,40 GHz base, familia 26 modelo 68; L1 12×48 KB + 12×32 KB, L2 12×1 MB, L3 2×32 MB; AVX-512. MSI MAG B650 TOMAHAWK WIFI, BIOS 1.R3 (2026-09-07). 2 × 16 GB DDR5 UD5-6000 en P0 CHANNEL A y B a 6000 MT/s. Con el servicio Dev instalado: EXPO 1/XMP 1 6000 CL30, EXPO 2/XMP 2 5600 CL40, fábrica 4800 CL40. RTX 4070 Ti SUPER 16 GB (driver 32.0.15.9649) y Radeon integrada.
- `tools/ui-simple-games-test.js`: **51 OK / 0 FAIL** (13 del panel, con esos datos reales).
- `tools/i18n-check.js`: 0 errores en en/pt/fr/de (`tools/i18n-add-equipo.js`).

## Sin probar

- **tRCD/tRP/tRAS reales**: el servicio Dev instalado es anterior y no los publica (salen «?»). Al reinstalar Vigia Dev (`bash tools/dev.sh --instalar`, un «Sí» de UAC) el servicio nuevo los publica; comprobar que EXPO 1 y XMP 1 dan los mismos números.
- **Prueba de velocidad en el PC real**: no se lanzó porque había un juego abierto.
