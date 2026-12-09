# Temperatura del procesador: fuentes de lectura

Estado: investigación (2026-11-10). No hay código en Vigia todavía.

Para qué: la edición de la Microsoft Store no puede llevar el servicio VigiaSensores ni PawnIO (norma 10.2.4, servicios
y drivers NT que no son de Microsoft). Esto es lo que existe para leer la temperatura de un AMD Ryzen sin ellos.

## Resumen

| Vía | Temperatura real del procesador | Driver | Admin | Vigia lo puede repartir | Veredicto |
|---|---|---|---|---|---|
| Zona térmica ACPI (`MSAcpi_ThermalZoneTemperature`, contador `Thermal Zone Information`) | Solo si la placa la publica, y es de la placa, no del procesador | No | No | Sí | Ya se usa si existe. En la MSI B650 Tomahawk: «Not supported» |
| **AMD Ryzen Master Monitoring SDK** | **Sí** (paquete y por núcleo) | El de AMD (`AMDRyzenMasterDriverV31`), firmado por AMD | **Sí** | **No**: el usuario lo baja de AMD | **Vía elegida para la tienda** |
| `Platform.dll`/`Device.dll` dentro de AMD Software (`C:\Program Files\AMD\CNext\CNext`) | Sí, en teoría | El de AMD | Sí | No | Descartada: sin documentar y exporta también overclock (`SetPPTLimit`, `SetOverclockFreqAllCores`, `SetCurrentVoltage`…) |
| ADLX (driver gráfico AMD) | No: `IADLXSystemMetrics` da uso de CPU, RAM y SmartShift, no temperatura | No | No | — | No sirve para el procesador |
| WMI de MSI (`MSI_BiosSetting`, `Msi_Ap_Service`) | No: es para ajustes de BIOS | No | Sí («Access denied» sin admin) | — | No sirve |
| Memoria compartida de HWiNFO / LibreHardwareMonitor | Sí, si el usuario los tiene abiertos | El de ellos | — | — | Descartada: depende de otro programa con driver |
| Estimar por uso y consumo | No (número inventado) | No | No | Sí | Descartada |

Temperatura de la RAM: no hay ninguna vía sin driver. El SDK de AMD da tiempos y velocidad de la memoria, no su
temperatura. Sigue siendo solo con PawnIO (SMBus/SPD).

## Lo comprobado en el PC del dueño (Ryzen 9 9900X, MSI B650 Tomahawk, sin admin)

- `AMDRyzenMasterDriverV31` instalado y en marcha (`C:\Windows\System32\AMDRyzenMasterDriver.sys`, 3.1.0.0, firmado
  «Advanced Micro Devices»). Llegó con AMD Software (Adrenalin), no con el SDK.
- Abrir `\\.\AMDRyzenMasterDriverV31` sin admin: error 5 (acceso denegado). Confirma que hace falta administrador.
- SDK no instalado (no existe `HKLM\Software\AMD\RyzenMasterMonitoringSDK`).
- Runtime de Visual C++ presente (`vcruntime140.dll`, `msvcp140.dll`), que pide `Platform.dll`.

## Cómo lo usa el SDK (de su ejemplo oficial, vía cpu-temp-widget, MIT)

1. Leer `InstallationPath` de `HKLM\Software\AMD\RyzenMasterMonitoringSDK` (desde 3.1; 3.0 usaba `AMDRMSDKPATH`).
2. Comprobar que el driver abre (`\\.\AMDRyzenMasterDriverV31`).
3. `LoadLibraryEx(<ruta>\bin\Platform.dll, LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR | LOAD_LIBRARY_SEARCH_SYSTEM32)`.
4. `GetPlatform().Init()` → `GetIDeviceManager().GetDevice(dtCPU, 0)` → `ICPUEx::GetCPUParameters(p)` →
   `p.dTemperature` (°C). `GetCurrentTemperature()` ya no existe en 3.1.
5. AMD: llamar a `GetCPUParameters` como mucho una vez por segundo y no a la vez que otras herramientas que usan la SMU.

La API son interfaces C++ (tablas virtuales), no funciones C. Desde C# hay dos caminos: un DLL puente en C++ (como
cpu-temp-widget; aquí no hay compilador C++ ni WDK instalados) o llamar a la tabla virtual con punteros a función, que
exige el orden exacto de métodos de `IPlatform.h`, `IDeviceManager.h` e `ICPUEx.h` y el diseño de `CPUParameters`.
Esos encabezados vienen dentro del SDK.

## Reglas para Vigia (si se hace)

- **No instalar ni arrancar el driver de AMD.** El ejemplo de AMD y cpu-temp-widget crean el servicio del driver si
  falta (`CreateService` `SERVICE_KERNEL_DRIVER`); eso sería que Vigia instala un driver y vuelve a chocar con 10.2.4.
  Vigia solo usa el driver si ya está en marcha; si no, dice qué falta.
- **No repartir nada de AMD.** Ni `Platform.dll`, ni `Device.dll`, ni el `.sys`. El usuario acepta la licencia de AMD
  y lo instala él (cpu-temp-widget y TMOG dicen lo mismo de la licencia; ver «Licencia del SDK» abajo).
- **Solo `GetCPUParameters` y lecturas.** Nada de las funciones de overclock.
- **Administrador por el ayudante**, a pedido, nunca con Vigia entera elevada sin preguntar. Un hilo dedicado, una
  llamada por segundo como mucho, con tiempo límite.
- Mensajes: «Instala el complemento gratis de AMD» (con enlace a amd.com), «Necesita permiso de administrador»,
  «AMD no da soporte a este procesador», «En máquina virtual no se puede leer».
- Solo AMD Ryzen. Intel no tiene un SDK equivalente público.

## Prueba real en este PC (2026-11-10, Ryzen 9 9900X)

- SDK 3.1.1.5478 instalado en `C:\Program Files\AMD\RyzenMasterMonitoringSDK\`. El `.exe` de AMD en silencio
  (`/S /V"SILENT=1 /qn"`) falla con 1603: su paso interno espera `D:\Packages`. Lo que funciona es el MSI de dentro
  con `msiexec /i ... QTLAUNCH=1 /qn` (sin `QTLAUNCH=1` también da 1603).
- **El SDK instala su propio driver**: `AMDRyzenMasterDriverV32`, arranque automático, en
  `C:\Program Files\AMD\RyzenMasterMonitoringSDK\bin\AMDRyzenMasterDriver.sys`. Convive con el `V31` de AMD Software.
- Prueba en C# (.NET 10, punteros a función sobre las tablas virtuales; sin C++), solo `GetCPUParameters`:
  - Sin administrador: `IPlatform::Init` = false.
  - Con administrador: `Init` = true, CPU «AMD Ryzen 9 9900X», 12 núcleos, familia 0x1A, Socket AM5.
    Tres lecturas a 1 s: 56.8 / 62.6 / 61.9 °C; por núcleo 43–61 °C; PPT 73–81 W de 162 W; relojes 4.5–5.5 GHz.
    `UnInit` correcto.
- Orden de la tabla virtual usado (MSVC x64): `IPlatform` 0 Init, 1 UnInit, 2 GetIDeviceManager;
  `IDeviceManager` 2 GetDevice, 6 GetTotalDeviceCount; `IDevice`/`ICPUEx` 2 GetName, 4 GetVendor, 7 GetType,
  14 GetCoreCount, 16 GetPackage, 17 GetCPUParameters, 19 GetFamily. `CPUParameters`: núcleos +8, puntero a MHz +32,
  puntero a °C por núcleo +40, °C +72.

- Desinstalado el mismo día (`msiexec /x {D12D4281-FA93-4622-84B8-7695F34C7322}`, rc 0): se fue también el driver `V32`.
  Decisión: no se usa en Vigia (licencia de evaluación). Vigia normal sigue con PawnIO.

## Licencia del SDK (leída en `License.rtf` del SDK)

- Es una **licencia de evaluación**: «install, use and copy the Software for internal use solely for the purpose of
  evaluating». No da permiso claro para usarlo en un programa que se reparte a la gente.
- Permite redistribuir (solo binarios) si cada destinatario acepta la misma licencia. Prohíbe modificar, sublicenciar,
  desensamblar y meterlo en algo con licencia libre.
- Conclusión: antes de que Vigia lo use para usuarios hace falta pedir permiso por escrito a AMD (programa de
  desarrolladores del SDK). Hasta entonces, solo prueba interna.

## Pendiente

- Escribir a AMD: ¿puede una app gratuita (PolyForm Noncommercial) cargar el SDK que el usuario instaló él mismo?
- Confirmar con Microsoft que una app de tienda que pide admin a pedido para un driver de otro fabricante es aceptable.
- Aunque AMD diga sí, el SDK instala un driver en el PC: para la tienda vale solo si lo instala el usuario desde amd.com.

## Fuentes

- AMD Ryzen Master Monitoring SDK: https://www.amd.com/en/developer/ryzen-master-monitoring-sdk.html
- Documento AMD 71923 (SDK 3.1.1.5478): https://docs.amd.com/v/u/en-US/71923_AMD_RyzenMaster_Monitoring_SDK_3.1.1.5478
- cpu-temp-widget (MIT), `native/RmTemp.cpp` y README: https://github.com/eddygk/cpu-temp-widget
- TMOG, por qué no trae el SDK y por qué pide admin: https://www.tmog.org/amd-thermals.html
- ADLX `IADLXSystemMetrics`: https://gpuopen.com/manuals/adlx/adlx-sdk-references/adlx-interfaces/performance-monitoring/iadlxsystemmetrics/
- Linux `k10temp.c` (registro SMN `0x00059800`, para entender lo que lee PawnIO): https://github.com/torvalds/linux/blob/master/drivers/hwmon/k10temp.c
